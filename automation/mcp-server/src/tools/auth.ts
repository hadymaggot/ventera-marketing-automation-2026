import { Tool } from '@modelcontextprotocol/sdk/types.js'
import { SalesLinkAPIService } from '../services/saleslink-api'
import { LoginCredentialsSchema } from '../types/mcp'

export const authTools: Tool[] = [
  {
    name: 'saleslink_login',
    description: 'Authenticate dengan SalesLink untuk mendapatkan akses ke automation tools',
    inputSchema: {
      type: 'object',
      properties: {
        email: {
          type: 'string',
          format: 'email',
          description: 'Email address untuk login SalesLink'
        },
        password: {
          type: 'string',
          description: 'Password untuk akun SalesLink'
        },
        workspace_slug: {
          type: 'string',
          description: 'Optional workspace slug, jika kosong akan gunakan workspace pertama'
        }
      },
      required: ['email', 'password']
    }
  },

  {
    name: 'saleslink_logout',
    description: 'Logout dari SalesLink dan clear session',
    inputSchema: {
      type: 'object',
      properties: {},
      required: []
    }
  },

  {
    name: 'saleslink_get_session',
    description: 'Cek status authentication session saat ini',
    inputSchema: {
      type: 'object',
      properties: {},
      required: []
    }
  }
]

export async function handleAuthTool(
  name: string,
  arguments_: unknown,
  apiService: SalesLinkAPIService
): Promise<any> {
  switch (name) {
    case 'saleslink_login': {
      try {
        const credentials = LoginCredentialsSchema.parse(arguments_)
        const session = await apiService.login(credentials)
        
        return {
          success: true,
          message: 'Successfully authenticated with SalesLink',
          session_info: {
            workspace_id: session.workspace_id,
            user_id: session.user_id,
            expires_at: new Date(session.expires_at).toISOString()
          }
        }
      } catch (error: any) {
        return {
          success: false,
          error: error.message,
          code: error.code || 'AUTH_ERROR'
        }
      }
    }

    case 'saleslink_logout': {
      apiService.logout()
      return {
        success: true,
        message: 'Logged out from SalesLink'
      }
    }

    case 'saleslink_get_session': {
      const session = apiService.getCurrentSession()
      
      if (!session) {
        return {
          success: false,
          authenticated: false,
          message: 'No active session'
        }
      }

      const isExpired = Date.now() > session.expires_at
      
      return {
        success: true,
        authenticated: !isExpired,
        session_info: {
          workspace_id: session.workspace_id,
          user_id: session.user_id,
          expires_at: new Date(session.expires_at).toISOString(),
          is_expired: isExpired
        }
      }
    }

    default:
      throw new Error(`Unknown auth tool: ${name}`)
  }
}