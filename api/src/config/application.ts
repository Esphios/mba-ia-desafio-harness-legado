// Keep each getter lazy: pure service tests do not require a database URL.
export const getPort = () => process.env.PORT || 4000
export const getJwtSecret = () => process.env.JWT_SECRET || 'dev-secret'
export const getUploadDirectory = () => process.env.UPLOAD_DIR || '/tmp/balcao/uploads'
export const getAiMode = () => process.env.AI_MODE
export const getOpenAiApiKey = () => process.env.OPENAI_API_KEY
export const getTriageInterval = () => Number(process.env.TRIAGE_INTERVAL_MS || 2000)
