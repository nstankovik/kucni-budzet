# Zajedničke promenljive za setup.sh, start.sh i stop.sh
DEV_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(dirname "$DEV_DIR")"
BIN="$DEV_DIR/bin"; LOGS="$DEV_DIR/logs"; DB=kucni_budzet
set -a; [ -f "$DEV_DIR/.env.local" ] && . "$DEV_DIR/.env.local"; set +a
psql_su() { runuser -u postgres -- psql -v ON_ERROR_STOP=1 -q "$@"; }
auth_env() {
  export GOTRUE_DB_DRIVER=postgres
  export GOTRUE_DB_DATABASE_URL="postgres://supabase_auth_admin:${AUTH_ADMIN_PASSWORD}@127.0.0.1:5432/${DB}"
  export DATABASE_URL="$GOTRUE_DB_DATABASE_URL"
  export GOTRUE_DB_MIGRATIONS_PATH="$BIN/migrations"
  export GOTRUE_SITE_URL=http://localhost:5173
  export API_EXTERNAL_URL=http://localhost:54321/auth/v1
  export GOTRUE_API_HOST=127.0.0.1 PORT=9999
  export GOTRUE_JWT_SECRET="$JWT_SECRET" GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated
  export GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role
  export GOTRUE_DISABLE_SIGNUP=true GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_MAILER_AUTOCONFIRM=true
  export GOTRUE_MFA_TOTP_ENROLL_ENABLED=true GOTRUE_MFA_TOTP_VERIFY_ENABLED=true
  export GOTRUE_LOG_LEVEL=warn
}
