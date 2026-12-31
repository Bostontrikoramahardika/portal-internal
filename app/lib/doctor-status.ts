import inventory from './access-inventory.json'

/**
 * Status Doctor yang aman ditampilkan ke Super Admin.
 * Hanya boolean ada/tidak untuk env — nilai env TIDAK PERNAH ikut terkirim.
 */
export const REQUIRED_ENV_VARS = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_URL',
  'GDRIVE_FOLDER_ID',
  'GDRIVE_OAUTH_CLIENT_ID',
  'GDRIVE_OAUTH_CLIENT_SECRET',
  'GDRIVE_OAUTH_REFRESH_TOKEN',
] as const

export interface InventoryRoute {
  path: string
  methods: string[]
  authDetected: boolean
  serviceRole: boolean
  classification: string
}
export interface InventoryPage {
  path: string
  usesPageHeader: boolean
  classification: string
  exceptionReason: string | null
}
export interface AccessInventory {
  version: number
  routes: InventoryRoute[]
  pages: InventoryPage[]
  baseline: {
    emojiOccurrences: number
    emojiFiles: number
    arbitraryHexClasses: number
    arbitraryHexUnique: number
    pagesWithoutPageHeader: number
    strayRootFiles: string[]
  }
  themeTokens: Record<string, string | null>
}

export const ACCESS_INVENTORY = inventory as unknown as AccessInventory

export function envPresence(
  env: Record<string, string | undefined>
): Record<string, boolean> {
  const out: Record<string, boolean> = {}
  for (const name of REQUIRED_ENV_VARS) out[name] = Boolean(env[name]?.trim())
  return out
}

export function inventorySummary(inv: AccessInventory = ACCESS_INVENTORY) {
  const legacyRoutes = inv.routes.filter((r) => r.classification === 'legacy-review')
  return {
    totalRoutes: inv.routes.length,
    totalPages: inv.pages.length,
    protectedDetected: inv.routes.filter((r) => r.authDetected).length,
    serviceRoleRoutes: inv.routes.filter((r) => r.serviceRole).length,
    legacyReviewCount: legacyRoutes.length,
    legacyReviewRoutes: legacyRoutes.map((r) => r.path),
    dashboardPages: inv.pages.filter((p) => p.path.startsWith('/dashboard')).length,
    pagesWithPageHeader: inv.pages.filter((p) => p.usesPageHeader).length,
    pagesWithoutPageHeader: inv.pages.filter((p) => !p.usesPageHeader).length,
    baseline: inv.baseline,
    themeTokens: inv.themeTokens,
  }
}

export type DoctorRepairMode = 'dev-write' | 'read-only'

export function buildDoctorStatus(args: {
  env: Record<string, string | undefined>
  commitSha?: string | null
  nodeEnv?: string | null
}) {
  const repairMode: DoctorRepairMode =
    args.nodeEnv && args.nodeEnv !== 'production' ? 'dev-write' : 'read-only'
  return {
    commitSha: args.commitSha || null,
    nodeEnv: args.nodeEnv || 'unknown',
    repairMode,
    env: envPresence(args.env),
    envMissing: REQUIRED_ENV_VARS.filter((n) => !args.env[n]?.trim()),
    inventory: inventorySummary(),
  }
}
