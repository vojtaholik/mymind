#!/bin/bash
# Wrapper script for Claude Code integration
# Usage: ./cli/mymind-wrapper.sh <skill_name> <json_params>

cd "$(dirname "$0")/.." || exit 1
exec bun cli/mymind.ts "$@"

