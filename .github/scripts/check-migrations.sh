#!/usr/bin/env bash
# Checks the Prisma migrations of a Pull Request (backend/CODING.md § Database migrations):
#   1. a migration that exists on the target branch is never modified, renamed or deleted;
#   2. a new migration comes after the latest migration of the target branch.
# Usage: check-migrations.sh <target commit> <pull request commit>
# Locally: bash .github/scripts/check-migrations.sh origin/dev HEAD
set -euo pipefail

BASE="$1"
HEAD="$2"
MIGRATIONS=backend/prisma/migrations
status=0

# Three dots: compare with the commit the branch started from, so that migrations merged on the
# target branch since then are not seen as deleted by this branch.
changed=$(git diff --name-only --diff-filter=MDR "$BASE...$HEAD" -- "$MIGRATIONS")
if [ -n "$changed" ]; then
  echo "::error::A merged migration was modified, renamed or deleted. Create a new migration instead:"
  echo "$changed"
  status=1
fi

latest=$(git ls-tree -d --name-only "$BASE:$MIGRATIONS" 2>/dev/null | sort | tail -n 1)
added=$(git diff --name-only --diff-filter=A "$BASE...$HEAD" -- "$MIGRATIONS" |
  awk -F/ 'NF > 4 { print $4 }' | sort -u)
for migration in $added; do
  if [ -n "$latest" ] && [[ ! "$migration" > "$latest" ]]; then
    echo "::error::Migration $migration is older than $latest, the latest one of the target" \
      "branch. Rebase on it, delete your migration and create it again (npm run db:migrate)."
    status=1
  fi
done

if [ "$status" -eq 0 ]; then
  echo "Migrations: OK (latest on the target branch: ${latest:-none}; new: ${added:-none})"
fi
exit "$status"
