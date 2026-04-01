class IndonesianPatterns {
    constructor() {
        // Indonesian ISP dan provider weights
        this.indonesianProviders = {
            // Major Indonesian ISPs
            'telkom.net': { weight: 25, type: 'isp', confidence: 25 },
            'telkom.co.id': { weight: 25, type: 'isp', confidence: 25 },
            'indosat.net.id': { weight: 25, type: 'isp', confidence: 25 },
            'indosatm2.com': { weight: 25, type: 'isp', confidence: 25 },
            'xl.co.id': { weight: 25, type: 'isp', confidence: 25 },
            'tri.co.id': { weight: 25, type: 'isp', confidence: 25 },
            'smartfren.com': { weight: 25, type: 'isp', confidence: 25 },
            
            // International providers popular in Indonesia
            'gmail.com': { weight: 20, type: 'international', confidence: 20 },
            'yahoo.com': { weight: 18, type: 'international', confidence: 18 },
            'yahoo.co.id': { weight: 22, type: 'localized', confidence: 22 },
            'outlook.com': { weight: 16, type: 'international', confidence: 16 },
            'hotmail.com': { weight: 14, type: 'international', confidence: 14 },
            
            // Indonesian corporate domains
            '.co.id': { weight: 30, type: 'corporate', confidence: 30 },
            '.id': { weight: 28, type: 'corporate', confidence: 28 },
            '.go.id': { weight: 35, type: 'government', confidence: 35 },
            '.ac.id': { weight: 32, type: 'educational', confidence: 32 },
            '.sch.id': { weight: 30, type: 'school', confidence: 30 },
            '.web.id': { weight: 25, type: 'web', confidence: 25 },
            '.net.id': { weight: 25, type: 'network', confidence: 25 },
            '.or.id': { weight: 28, type: 'organization', confidence: 28 }
        };

        // Major Indonesian corporations
        this.indonesianCorporations = {
            // Banks
            'bca.co.id': { weight: 40, type: 'banking', confidence: 40 },
            'mandiri.co.id': { weight: 40, type: 'banking', confidence: 40 },
            'bni.co.id': { weight: 40, type: 'banking', confidence: 40 },
            'bri.co.id': { weight: 40, type: 'banking', confidence: 40 },
            'cimb.co.id': { weight: 38, type: 'banking', confidence: 38 },
            'danamon.co.id': { weight: 38, type: 'banking', confidence: 38 },
            'permatabank.co.id': { weight: 38, type: 'banking', confidence: 38 },
            
            // Telecommunications
            'telkomsel.com': { weight: 40, type: 'telco', confidence: 40 },
            'indosat.com': { weight: 38, type: 'telco', confidence: 38 },
            'xl.co.id': { weight: 38, type: 'telco', confidence: 38 },
            'smartfren.com': { weight: 36, type: 'telco', confidence: 36 },
            
            // E-commerce & Tech
            'tokopedia.com': { weight: 40, type: 'ecommerce', confidence: 40 },
            'bukalapak.com': { weight: 38, type: 'ecommerce', confidence: 38 },
            'shopee.co.id': { weight: 40, type: 'ecommerce', confidence: 40 },
            'blibli.com': { weight: 36, type: 'ecommerce', confidence: 36 },
            'lazada.co.id': { weight: 38, type: 'ecommerce', confidence: 38 },
            'gojek.com': { weight: 42, type: 'tech', confidence: 42 },
            'grab.com': { weight: 40, type: 'tech', confidence: 40 },
            'traveloka.com': { weight: 40, type: 'tech', confidence: 40 },
            'tiket.com': { weight: 36, type: 'tech', confidence: 36 },
            
            // Media & Publishing
            'kompas.com': { weight: 38, type: 'media', confidence: 38 },
            'detik.com': { weight: 36, type: 'media', confidence: 36 },
            'liputan6.com': { weight: 36, type: 'media', confidence: 36 },
            'tempo.co': { weight: 36, type: 'media', confidence: 36 },
            
            // Government
            'kemenkeu.go.id': { weight: 45, type: 'government', confidence: 45 },
            'kemendag.go.id': { weight: 45, type: 'government', confidence: 45 },
            'kominfo.go.id': { weight: 45, type: 'government', confidence: 45 },
            'bps.go.id': { weight: 45, type: 'government', confidence: 45 },
            
            // Education
            'ui.ac.id': { weight: 42, type: 'university', confidence: 42 },
            'itb.ac.id': { weight: 42, type: 'university', confidence: 42 },
            'ugm.ac.id': { weight: 42, type: 'university', confidence: 42 },
            'its.ac.id': { weight: 40, type: 'university', confidence: 40 },
            'unpad.ac.id': { weight: 40, type: 'university', confidence: 40 },
            'undip.ac.id': { weight: 40, type: 'university', confidence: 40 },
            'uny.ac.id': { weight: 38, type: 'university', confidence: 38 }
        };

        // Gmail Indonesia pattern recognition
        this.gmailIndonesianPatterns = [
            /\b(id|indo|indonesia|jakarta|surabaya|bandung|medan|semarang|makassar|palembang|tangerang|bekasi|depok|yogyakarta|malang|solo|balikpapan|banjarmasin|pekanbaru|padang|denpasar|manado|samarinda|batam|pontianak|jambi|cirebon|sukabumi|serang|tegal|kediri|probolinggo|magelang|tasikmalaya|bengkulu|palu|kendari|mataram|kupang|jayapura|ambon|ternate)\b/i,
            /\d{4}(id|indo)$/i,
            /(jakarta|jkt|sby|bdg|mdn|smg|mks|plg|tng|bks|dpk|ygk|mlg|solo|balikpapan|bjm|pkn|pdg|dps|mdo|smd|btm|ptk|jmb|crb|skb|srg|tgl|kdr|pbg|mgl|tsk|bgl|palu|kdi|mtr|kpg|jpr|amb|tnt)[\d_\.]/i,
            /^(ahmad|muhammad|siti|sri|budi|andi|nur|rizky|devi|putri|indra|agus|wulan|sari|dewi|made|ketut|wayan|nyoman|kadek|gede|putu|ida|komang)[\d_\.]/i
        ];

        // Common Indonesian name patterns (for business email validation)
        this.indonesianNames = {
            firstNames: [
                'ahmad', 'muhammad', 'siti', 'sri', 'budi', 'andi', 'nur', 'rizky', 'devi', 'putri',
                'indra', 'agus', 'wulan', 'sari', 'dewi', 'made', 'ketut', 'wayan', 'nyoman',
                'kadek', 'gede', 'putu', 'ida', 'komang', 'surya', 'cahya', 'wijaya', 'pratama',
                'kusuma', 'santoso', 'setiawan', 'gunawan', 'susanto', 'hartono', 'kurniawan'
            ],
            lastNames: [
                'wijaya', 'santoso', 'setiawan', 'gunawan', 'susanto', 'hartono', 'kurniawan',
                'permana', 'sari', 'wati', 'ningsih', 'dewi', 'utami', 'lestari', 'anggraeni',
                'pratiwi', 'rahayu', 'safitri', 'maharani', 'puspita', 'handayani', 'nurjannah'
            ]
        };
    }

    analyzeEmail(email) {
        const [localPart, domain] = email.toLowerCase().split('@');
        let confidenceBoost = 0;
        const analysis = {
            isIndonesian: false,
            providerType: null,
            patterns: [],
            confidenceBoost: 0
        };

        // Check Indonesian providers
        const providerInfo = this.checkIndonesianProvider(domain);
        if (providerInfo.isIndonesian) {
            analysis.isIndonesian = true;
            analysis.providerType = providerInfo.type;
            analysis.patterns.push(`Indonesian ${providerInfo.type} provider`);
            confidenceBoost += providerInfo.confidence;
        }

        // Check Indonesian corporations
        const corporateInfo = this.checkIndonesianCorporate(domain);
        if (corporateInfo.isCorporate) {
            analysis.isIndonesian = true;
            analysis.providerType = corporateInfo.type;
            analysis.patterns.push(`Indonesian ${corporateInfo.type} domain`);
            confidenceBoost += corporateInfo.confidence;
        }

        // Special Gmail Indonesia pattern analysis
        if (domain === 'gmail.com') {
            const gmailAnalysis = this.analyzeGmailIndonesian(localPart);
            if (gmailAnalysis.isIndonesian) {
                analysis.isIndonesian = true;
                analysis.patterns.push(...gmailAnalysis.patterns);
                confidenceBoost += gmailAnalysis.confidenceBoost;
            }
        }

        // Check for Indonesian name patterns
        const nameAnalysis = this.analyzeIndonesianNames(localPart);
        if (nameAnalysis.hasIndonesianName) {
            analysis.patterns.push('Indonesian name pattern detected');
            confidenceBoost += nameAnalysis.confidenceBoost;
        }

        // Check for Indonesian TLD domains
        const tldAnalysis = this.analyzeTLD(domain);
        if (tldAnalysis.isIndonesian) {
            analysis.isIndonesian = true;
            analysis.patterns.push(tldAnalysis.description);
            confidenceBoost += tldAnalysis.confidenceBoost;
        }

        analysis.confidenceBoost = Math.min(confidenceBoost, 50); // Cap at 50 points bonus
        return analysis;
    }

    checkIndonesianProvider(domain) {
        const provider = this.indonesianProviders[domain];
        if (provider) {
            return {
                isIndonesian: true,
                type: provider.type,
                confidence: provider.confidence
            };
        }
        return { isIndonesian: false, type: null, confidence: 0 };
    }

    checkIndonesianCorporate(domain) {
        const corporate = this.indonesianCorporations[domain];
        if (corporate) {
            return {
                isCorporate: true,
                type: corporate.type,
                confidence: corporate.confidence
            };
        }
        return { isCorporate: false, type: null, confidence: 0 };
    }

    analyzeGmailIndonesian(localPart) {
        let confidenceBoost = 0;
        const patterns = [];
        let isIndonesian = false;

        for (const pattern of this.gmailIndonesianPatterns) {
            if (pattern.test(localPart)) {
                isIndonesian = true;
                confidenceBoost += 8; // Each pattern adds 8 points
                patterns.push('Gmail Indonesian pattern detected');
            }
        }

        // Check for Indonesian cities/regions in email
        const indonesianCities = [
            'jakarta', 'surabaya', 'bandung', 'medan', 'semarang', 'makassar', 'palembang',
            'tangerang', 'bekasi', 'depok', 'yogyakarta', 'malang', 'solo', 'bogor',
            'batam', 'pekanbaru', 'banjarmasin', 'padang', 'denpasar', 'samarinda'
        ];

        for (const city of indonesianCities) {
            if (localPart.includes(city)) {
                isIndonesian = true;
                confidenceBoost += 10;
                patterns.push(`Indonesian city (${city}) in email`);
                break; // Only count one city
            }
        }

        return {
            isIndonesian,
            patterns,
            confidenceBoost: Math.min(confidenceBoost, 25) // Cap Gmail bonus at 25
        };
    }

    analyzeIndonesianNames(localPart) {
        let hasIndonesianName = false;
        let confidenceBoost = 0;

        // Check for Indonesian first names
        for (const firstName of this.indonesianNames.firstNames) {
            if (localPart.startsWith(firstName)) {
                hasIndonesianName = true;
                confidenceBoost += 5;
                break;
            }
        }

        // Check for Indonesian last names
        for (const lastName of this.indonesianNames.lastNames) {
            if (localPart.includes(lastName)) {
                hasIndonesianName = true;
                confidenceBoost += 5;
                break;
            }
        }

        return {
            hasIndonesianName,
            confidenceBoost: Math.min(confidenceBoost, 10) // Cap name bonus at 10
        };
    }

    analyzeTLD(domain) {
        // Check Indonesian TLD patterns
        for (const tld in this.indonesianProviders) {
            if (tld.startsWith('.') && domain.endsWith(tld)) {
                return {
                    isIndonesian: true,
                    description: `Indonesian ${this.indonesianProviders[tld].type} domain`,
                    confidenceBoost: this.indonesianProviders[tld].confidence
                };
            }
        }

        return {
            isIndonesian: false,
            description: null,
            confidenceBoost: 0
        };
    }

    // Get specific validation rules for Indonesian providers
    getProviderValidationRules(domain) {
        const rules = {
            strictness: 'medium',
            allowCatchAll: true,
            skipSMTPCheck: false,
            customTimeouts: {}
        };

        // Special rules for major Indonesian ISPs
        if (['telkom.net', 'indosat.net.id', 'xl.co.id'].includes(domain)) {
            rules.strictness = 'high';
            rules.allowCatchAll = false;
            rules.customTimeouts.smtp = 8000; // Longer timeout for Indonesian ISPs
        }

        // Gmail Indonesia gets special treatment
        if (domain === 'gmail.com') {
            rules.strictness = 'high';
            rules.allowCatchAll = false;
            rules.customTimeouts.smtp = 6000;
        }

        // Government domains require high confidence
        if (domain.endsWith('.go.id')) {
            rules.strictness = 'very-high';
            rules.allowCatchAll = false;
            rules.skipSMTPCheck = false; // Always verify government emails
        }

        return rules;
    }
}

module.exports = IndonesianPatterns;