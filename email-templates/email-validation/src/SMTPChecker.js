const net = require('net');
const dns = require('dns').promises;

class SMTPChecker {
    constructor(options = {}) {
        this.timeout = options.timeout || 5000;
        this.fromEmail = options.fromEmail || 'validator@ventera.ai';
        this.maxRetries = options.maxRetries || 2;
        this.connectionPooling = options.connectionPooling || false;
        
        // Connection pools for reuse
        this.connectionPools = new Map();
        
        // Rate limiting
        this.requestCounts = new Map();
        this.maxRequestsPerHour = options.maxRequestsPerHour || 100;
        
        // Indonesian ISP specific settings
        this.ispSettings = {
            'gmail.com': { timeout: 8000, retries: 3, slowDown: true },
            'yahoo.com': { timeout: 7000, retries: 2, slowDown: true },
            'yahoo.co.id': { timeout: 8000, retries: 3, slowDown: true },
            'telkom.net': { timeout: 10000, retries: 3, slowDown: true },
            'indosat.net.id': { timeout: 10000, retries: 3, slowDown: true },
            'xl.co.id': { timeout: 9000, retries: 3, slowDown: true }
        };
    }

    async verifyEmail(email, options = {}) {
        const [localPart, domain] = email.toLowerCase().split('@');
        const startTime = Date.now();
        
        // Check rate limiting
        if (!this.checkRateLimit(domain)) {
            return {
                deliverable: false,
                reason: 'Rate limit exceeded for domain',
                confidence: 0,
                checked: true,
                processingTime: Date.now() - startTime
            };
        }

        try {
            // Get MX records with timeout
            const mxRecords = await this.getMXRecords(domain);
            if (!mxRecords || mxRecords.length === 0) {
                return {
                    deliverable: false,
                    reason: 'Tidak ada MX record',
                    confidence: 0,
                    checked: true,
                    processingTime: Date.now() - startTime
                };
            }

            // Sort MX records by priority
            mxRecords.sort((a, b) => a.priority - b.priority);

            // Get ISP-specific settings
            const ispConfig = this.ispSettings[domain] || {};
            const effectiveTimeout = options.timeout || ispConfig.timeout || this.timeout;
            const maxRetries = ispConfig.retries || this.maxRetries;

            // Try each MX record until one works
            let lastError = null;
            for (let i = 0; i < Math.min(mxRecords.length, 3); i++) {
                const mx = mxRecords[i];
                
                for (let retry = 0; retry <= maxRetries; retry++) {
                    try {
                        // Delay for Indonesian ISPs
                        if (ispConfig.slowDown && retry > 0) {
                            await this.delay(1000 * retry);
                        }
                        
                        const result = await this.checkSMTPMailbox(mx.exchange, email, {
                            timeout: effectiveTimeout,
                            retry: retry,
                            mx: mx
                        });
                        
                        if (result.checked) {
                            result.processingTime = Date.now() - startTime;
                            result.mxServer = mx.exchange;
                            result.retryCount = retry;
                            return result;
                        }
                        
                    } catch (error) {
                        lastError = error;
                        console.warn(`SMTP check failed for MX ${mx.exchange} (retry ${retry}):`, error.message);
                        
                        // Don't retry on certain errors
                        if (this.isFatalError(error)) {
                            break;
                        }
                    }
                }
            }

            return {
                deliverable: false,
                reason: lastError ? `All MX servers failed: ${lastError.message}` : 'Tidak ada MX server yang merespons',
                confidence: 0,
                checked: true,
                processingTime: Date.now() - startTime
            };

        } catch (error) {
            return {
                deliverable: false,
                reason: `SMTP verification error: ${error.message}`,
                confidence: 0,
                checked: true,
                processingTime: Date.now() - startTime
            };
        }
    }

    async getMXRecords(domain) {
        try {
            const timeout = 3000; // 3 second DNS timeout
            
            const mxPromise = dns.resolveMx(domain);
            const timeoutPromise = new Promise((_, reject) => {
                setTimeout(() => reject(new Error('DNS MX lookup timeout')), timeout);
            });
            
            return await Promise.race([mxPromise, timeoutPromise]);
        } catch (error) {
            if (error.message === 'DNS MX lookup timeout') {
                throw error;
            }
            return [];
        }
    }

    async checkSMTPMailbox(mxHost, email, options = {}) {
        return new Promise((resolve, reject) => {
            const socket = new net.Socket();
            let responses = [];
            let currentStep = 0;
            let buffer = '';
            let dataReceived = false;

            const steps = [
                { command: null, expectedCode: '220', description: 'Initial greeting' },
                { command: `EHLO ${this.getHeloHostname()}\r\n`, expectedCode: '250', description: 'EHLO handshake' },
                { command: `MAIL FROM:<${this.fromEmail}>\r\n`, expectedCode: '250', description: 'MAIL FROM' },
                { command: `RCPT TO:<${email}>\r\n`, expectedCode: '250', description: 'RCPT TO verification' },
                { command: `QUIT\r\n`, expectedCode: '221', description: 'QUIT' }
            ];

            const cleanup = () => {
                socket.removeAllListeners();
                if (!socket.destroyed) {
                    socket.destroy();
                }
            };

            const effectiveTimeout = options.timeout || this.timeout;
            const timeout = setTimeout(() => {
                cleanup();
                resolve({
                    deliverable: false,
                    reason: `SMTP timeout (${effectiveTimeout}ms) on ${mxHost}`,
                    confidence: 0,
                    checked: true,
                    timeoutOccurred: true
                });
            }, effectiveTimeout);

            socket.on('connect', () => {
                console.log(`📧 Connected to SMTP server: ${mxHost} (attempt ${(options.retry || 0) + 1})`);
                dataReceived = true;
            });

            socket.on('data', (data) => {
                dataReceived = true;
                buffer += data.toString();
                const lines = buffer.split('\r\n');
                buffer = lines.pop() || ''; // Keep incomplete line in buffer

                for (const line of lines) {
                    if (!line.trim()) continue;
                    
                    responses.push(line);
                    console.log(`📨 SMTP ${mxHost}: ${line}`);

                    const responseCode = line.substring(0, 3);
                    const isMultiLine = line.charAt(3) === '-';
                    
                    // Skip multi-line responses (wait for the final line)
                    if (isMultiLine) continue;

                    const currentStepInfo = steps[currentStep];

                    if (currentStep === 0) {
                        // Initial greeting
                        if (responseCode.startsWith('2')) {
                            currentStep++;
                            this.sendCommand(socket, steps[currentStep].command);
                        } else {
                            cleanup();
                            clearTimeout(timeout);
                            resolve({
                                deliverable: false,
                                reason: `Server greeting failed: ${line}`,
                                confidence: 0,
                                checked: true,
                                smtpResponse: line,
                                greetingFailed: true
                            });
                            return;
                        }
                    } else if (currentStep === 1) {
                        // EHLO response
                        if (responseCode.startsWith('2')) {
                            currentStep++;
                            this.sendCommand(socket, steps[currentStep].command);
                        } else {
                            // Try HELO instead of EHLO
                            const heloCommand = `HELO ${this.getHeloHostname()}\r\n`;
                            this.sendCommand(socket, heloCommand);
                        }
                    } else if (currentStep === 3) {
                        // RCPT TO response - this is what we care about
                        cleanup();
                        clearTimeout(timeout);

                        const result = this.interpretSMTPResponse(responseCode, line, email, mxHost);
                        result.checked = true;
                        result.smtpResponse = line;
                        result.allResponses = responses;
                        
                        resolve(result);
                        return;
                        
                    } else if (responseCode.startsWith('2') || responseCode.startsWith('3')) {
                        // Continue to next step
                        currentStep++;
                        if (currentStep < steps.length && steps[currentStep].command) {
                            this.sendCommand(socket, steps[currentStep].command);
                        }
                    } else if (responseCode.startsWith('4')) {
                        // Temporary failure - might work later
                        cleanup();
                        clearTimeout(timeout);
                        resolve({
                            deliverable: false,
                            reason: `Temporary SMTP failure: ${line}`,
                            confidence: 15, // Give some benefit of doubt
                            checked: true,
                            smtpResponse: line,
                            temporaryFailure: true
                        });
                        return;
                    } else {
                        // Error response
                        cleanup();
                        clearTimeout(timeout);
                        resolve({
                            deliverable: false,
                            reason: `SMTP error at ${currentStepInfo.description}: ${line}`,
                            confidence: 0,
                            checked: true,
                            smtpResponse: line,
                            stepFailed: currentStepInfo.description
                        });
                        return;
                    }
                }
            });

            socket.on('error', (error) => {
                cleanup();
                clearTimeout(timeout);
                
                // Classify error types
                let confidence = 0;
                let reason = `Socket error: ${error.message}`;
                
                if (error.code === 'ECONNREFUSED') {
                    reason = 'Connection refused - server tidak menerima koneksi';
                } else if (error.code === 'ENOTFOUND') {
                    reason = 'MX server tidak ditemukan';
                } else if (error.code === 'ETIMEDOUT') {
                    reason = 'Connection timeout - server tidak merespons';
                    confidence = 5; // Might be temporary
                }
                
                resolve({
                    deliverable: false,
                    reason,
                    confidence,
                    checked: true,
                    errorCode: error.code,
                    connectionFailed: true
                });
            });

            socket.on('close', () => {
                if (!dataReceived) {
                    cleanup();
                    clearTimeout(timeout);
                    resolve({
                        deliverable: false,
                        reason: 'Connection closed immediately - possible firewall block',
                        confidence: 0,
                        checked: true,
                        connectionClosed: true
                    });
                }
            });

            // Connect to SMTP server (port 25)
            try {
                socket.connect(25, mxHost);
            } catch (error) {
                cleanup();
                clearTimeout(timeout);
                resolve({
                    deliverable: false,
                    reason: `Connection setup failed: ${error.message}`,
                    confidence: 0,
                    checked: true,
                    setupFailed: true
                });
            }
        });
    }

    sendCommand(socket, command) {
        if (socket && !socket.destroyed) {
            console.log(`📤 SMTP Command: ${command.trim()}`);
            socket.write(command);
        }
    }

    interpretSMTPResponse(responseCode, fullResponse, email, mxHost) {
        const code = parseInt(responseCode);
        
        // 2xx codes - Success
        if (code >= 200 && code < 300) {
            return {
                deliverable: true,
                reason: 'Mailbox exists and accepting mail',
                confidence: 30,
                responseCode: code,
                mailboxExists: true
            };
        }
        
        // 4xx codes - Temporary failure
        if (code >= 400 && code < 500) {
            let reason = 'Temporary failure';
            let confidence = 10;
            
            if (code === 450) {
                reason = 'Mailbox temporarily unavailable';
            } else if (code === 451) {
                reason = 'Local error in processing';
            } else if (code === 452) {
                reason = 'Insufficient system storage';
            } else if (code === 421) {
                reason = 'Service not available';
                confidence = 5;
            }
            
            return {
                deliverable: false,
                reason: `${reason}: ${fullResponse}`,
                confidence,
                responseCode: code,
                temporaryFailure: true
            };
        }
        
        // 5xx codes - Permanent failure
        if (code >= 500 && code < 600) {
            let reason = 'Permanent failure';
            let confidence = 0;
            
            if (code === 550) {
                reason = 'Mailbox tidak ditemukan atau tidak dapat diakses';
            } else if (code === 551) {
                reason = 'User not local atau mailbox tidak ada';
            } else if (code === 552) {
                reason = 'Storage quota exceeded';
                confidence = 5; // Might be temporary
            } else if (code === 553) {
                reason = 'Invalid email address format';
            } else if (code === 554) {
                reason = 'Transaction failed';
            }
            
            return {
                deliverable: false,
                reason: `${reason}: ${fullResponse}`,
                confidence,
                responseCode: code,
                permanentFailure: true
            };
        }
        
        // Unknown response code
        return {
            deliverable: false,
            reason: `Unknown SMTP response: ${fullResponse}`,
            confidence: 0,
            responseCode: code,
            unknownResponse: true
        };
    }

    getHeloHostname() {
        // Use different HELO hostnames to avoid blacklisting
        const hostnames = [
            'mail.ventera.ai',
            'validator.ventera.ai', 
            'check.ventera.ai',
            'verify.ventera.ai'
        ];
        
        return hostnames[Math.floor(Math.random() * hostnames.length)];
    }

    async delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    checkRateLimit(domain) {
        const now = Date.now();
        const hourAgo = now - (60 * 60 * 1000);
        
        // Clean old entries
        for (const [key, timestamp] of this.requestCounts.entries()) {
            if (timestamp < hourAgo) {
                this.requestCounts.delete(key);
            }
        }
        
        // Count requests for this domain in the last hour
        let domainRequests = 0;
        for (const [key, timestamp] of this.requestCounts.entries()) {
            if (key.startsWith(`${domain}:`)) {
                domainRequests++;
            }
        }
        
        if (domainRequests >= this.maxRequestsPerHour) {
            return false;
        }
        
        // Record this request
        this.requestCounts.set(`${domain}:${now}`, now);
        return true;
    }

    isFatalError(error) {
        // Errors that shouldn't be retried
        const fatalCodes = ['ENOTFOUND', 'ECONNREFUSED'];
        return fatalCodes.includes(error.code);
    }

    // Check if domain has catch-all configuration (enhanced)
    async checkCatchAll(domain) {
        const testEmails = [
            `nonexistent-${Date.now()}@${domain}`,
            `invalid-${Math.random().toString(36).substring(7)}@${domain}`,
            `test-catchall-${Date.now()}@${domain}`
        ];
        
        let catchAllCount = 0;
        const results = [];
        
        try {
            for (const testEmail of testEmails) {
                const result = await this.verifyEmail(testEmail);
                results.push(result);
                
                if (result.deliverable) {
                    catchAllCount++;
                }
                
                // Small delay between tests
                await this.delay(500);
            }
            
            const hasCatchAll = catchAllCount >= 2; // If 2 or more random emails are "deliverable"
            
            return {
                hasCatchAll,
                confidence: hasCatchAll ? -20 : 10, // Penalty for catch-all
                testResults: results,
                catchAllCount,
                note: hasCatchAll ? 'Domain accepts all emails (catch-all)' : 'Domain has proper email filtering'
            };
        } catch (error) {
            return {
                hasCatchAll: false,
                confidence: 0,
                error: error.message,
                note: 'Could not determine catch-all status'
            };
        }
    }

    // Enhanced Indonesian ISP checking
    async checkIndonesianISP(domain) {
        const indonesianISPs = {
            'gmail.com': { weight: 15, note: 'Popular in Indonesia', verificationStrict: true },
            'yahoo.com': { weight: 12, note: 'Common in Indonesia', verificationStrict: true },
            'yahoo.co.id': { weight: 20, note: 'Indonesian Yahoo', verificationStrict: true },
            'outlook.com': { weight: 10, note: 'Microsoft provider', verificationStrict: false },
            'hotmail.com': { weight: 8, note: 'Legacy Microsoft', verificationStrict: false },
            
            // Indonesian ISPs
            'telkom.net': { weight: 25, note: 'Telkom Indonesia', verificationStrict: true },
            'telkom.co.id': { weight: 25, note: 'Telkom corporate', verificationStrict: true },
            'indosat.net.id': { weight: 25, note: 'Indosat Ooredoo', verificationStrict: true },
            'indosatm2.com': { weight: 25, note: 'Indosat M2', verificationStrict: true },
            'xl.co.id': { weight: 25, note: 'XL Axiata', verificationStrict: true },
            'tri.co.id': { weight: 25, note: 'Tri Indonesia', verificationStrict: true },
            'smartfren.com': { weight: 25, note: 'Smartfren', verificationStrict: true },
            
            // Indonesian domains
            '.co.id': { weight: 30, note: 'Indonesian corporate', verificationStrict: true },
            '.id': { weight: 28, note: 'Indonesian domain', verificationStrict: true },
            '.go.id': { weight: 35, note: 'Indonesian government', verificationStrict: true },
            '.ac.id': { weight: 32, note: 'Indonesian education', verificationStrict: true },
            '.sch.id': { weight: 30, note: 'Indonesian school', verificationStrict: true }
        };

        const domainLower = domain.toLowerCase();
        
        // Direct ISP match
        let ispInfo = indonesianISPs[domainLower];
        if (ispInfo) {
            return {
                isIndonesianISP: true,
                weight: ispInfo.weight,
                note: ispInfo.note,
                confidence: ispInfo.weight,
                verificationStrict: ispInfo.verificationStrict
            };
        }

        // Check Indonesian TLD patterns
        for (const tld in indonesianISPs) {
            if (tld.startsWith('.') && domainLower.endsWith(tld)) {
                ispInfo = indonesianISPs[tld];
                return {
                    isIndonesianISP: false,
                    isIndonesianDomain: true,
                    domainType: tld,
                    weight: ispInfo.weight,
                    note: ispInfo.note,
                    confidence: ispInfo.weight,
                    verificationStrict: ispInfo.verificationStrict
                };
            }
        }

        return {
            isIndonesianISP: false,
            isIndonesianDomain: false,
            weight: 0,
            confidence: 0,
            verificationStrict: false
        };
    }

    // Bulk SMTP verification with proper throttling
    async verifyEmailBatch(emails, options = {}) {
        const results = [];
        const batchSize = options.batchSize || 10;
        const delayBetweenBatches = options.delayBetweenBatches || 2000; // 2 seconds
        const delayBetweenEmails = options.delayBetweenEmails || 300; // 300ms
        
        console.log(`🚀 Starting batch SMTP verification for ${emails.length} emails`);
        
        for (let i = 0; i < emails.length; i += batchSize) {
            const batch = emails.slice(i, i + batchSize);
            console.log(`📧 Processing batch ${Math.ceil(i / batchSize) + 1}: emails ${i + 1}-${Math.min(i + batchSize, emails.length)}`);
            
            const batchResults = [];
            for (const email of batch) {
                try {
                    const result = await this.verifyEmail(email);
                    batchResults.push(result);
                    
                    // Log result
                    const status = result.deliverable ? '✅' : '❌';
                    console.log(`${status} ${email}: ${result.reason} (confidence: ${result.confidence})`);
                    
                    // Delay between emails
                    if (delayBetweenEmails > 0) {
                        await this.delay(delayBetweenEmails);
                    }
                } catch (error) {
                    batchResults.push({
                        email,
                        deliverable: false,
                        reason: `Batch error: ${error.message}`,
                        confidence: 0,
                        error: error.message
                    });
                    console.log(`❌ ${email}: Batch error - ${error.message}`);
                }
            }
            
            results.push(...batchResults);
            
            // Delay between batches (except for last batch)
            if (i + batchSize < emails.length && delayBetweenBatches > 0) {
                console.log(`⏳ Waiting ${delayBetweenBatches}ms before next batch...`);
                await this.delay(delayBetweenBatches);
            }
        }
        
        const successCount = results.filter(r => r.deliverable).length;
        console.log(`✅ Batch verification complete: ${successCount}/${results.length} deliverable`);
        
        return results;
    }

    // Performance monitoring
    getPerformanceStats() {
        const stats = {
            totalRequests: this.requestCounts.size,
            domainsChecked: new Set(Array.from(this.requestCounts.keys()).map(k => k.split(':')[0])).size,
            lastHourRequests: Array.from(this.requestCounts.values()).filter(t => 
                t > Date.now() - 60 * 60 * 1000
            ).length
        };
        
        return stats;
    }

    // Clear rate limiting (for admin use)
    clearRateLimits() {
        this.requestCounts.clear();
        console.log('✅ Rate limits cleared');
    }
}

module.exports = SMTPChecker;