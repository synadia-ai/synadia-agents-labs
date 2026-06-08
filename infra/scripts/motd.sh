# Sourced from ~/.bashrc on each interactive shell — keep it short and side-effect free.
printf '\n  \033[1msynadia-agents-labs\033[0m · workshop dev container\n'
printf '  examples: \033[36m/workspace\033[0m   ·   sanity check: \033[1mdoctor\033[0m\n'
printf '  NATS: %s\n' "${NATS_CONTEXT:+context:$NATS_CONTEXT}${NATS_CONTEXT:-${NATS_URL:-nats://nats:4222}}"
printf '  another terminal? \033[2mdocker compose -f infra/docker-compose.yml exec dev bash\033[0m\n\n'
