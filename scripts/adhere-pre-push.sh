#!/usr/bin/env bash
# adhere-pre-push.sh -- the adherence gate before a push leaves the laptop.
#
# Judges each pushed commit against its merge-base with origin/main using
# the adherence engine pinned in .github/workflows/gate.yml (tools_ref), so
# the hook reaches the verdict CI will. Lowered and not run fail the push;
# inconclusive passes, as in CI. The engine is fetched once, at the pin,
# into the per-user data dir, never into this checkout. CI's adherence job
# is still the required gate; this hook only catches it earlier.
#
# Called by .husky/pre-push with git's pre-push stdin.

set -euo pipefail

# --- Helpers -----------------------------------------------------------------

repo_root() {
    git rev-parse --path-format=absolute --show-toplevel
}

pinned_sha() {
    local root="$1"
    local sha
    sha="$(sed -n 's/^ *tools_ref: *\([0-9a-f]\{40\}\) *$/\1/p' "${root}/.github/workflows/gate.yml" | head -n 1)"
    if [[ -z "${sha}" ]]; then
        echo "adhere-pre-push: no tools_ref pin in .github/workflows/gate.yml" >&2
        return 1
    fi
    printf '%s\n' "${sha}"
}

engine_dir() {
    local sha="$1"
    printf '%s\n' "${XDG_DATA_HOME:-${HOME}/.local/share}/tedious-gm-mcp/adherence/${sha}"
}

ensure_engine() {
    local sha="$1"
    local dir
    dir="$(engine_dir "${sha}")"
    if [[ -x "${dir}/bin/adhere" ]]; then
        printf '%s\n' "${dir}"
        return 0
    fi
    echo "adhere-pre-push: fetching the adherence engine at ${sha}" >&2
    rm -rf "${dir}"
    mkdir -p "${dir}"
    git -C "${dir}" init -q
    git -C "${dir}" fetch -q --depth 1 https://github.com/9atatimer/workflows.git "${sha}"
    git -C "${dir}" checkout -q FETCH_HEAD
    printf '%s\n' "${dir}"
}

judge_push() {
    local root="$1" engine="$2"
    local local_ref local_sha base rc=0
    git -C "${root}" fetch -q origin main
    # git's pre-push stdin: <local ref> <local sha> <remote ref> <remote sha>.
    while read -r local_ref local_sha _ _; do
        # A deleted ref pushes no commit.
        if [[ "${local_sha}" =~ ^0+$ ]]; then
            continue
        fi
        base="$(git -C "${root}" merge-base origin/main "${local_sha}")"
        if [[ "${base}" == "${local_sha}" ]]; then
            continue
        fi
        echo "adhere-pre-push: judging ${local_ref} (${local_sha:0:12}) against ${base:0:12}" >&2
        if ! "${engine}/bin/adhere" judge --root "${root}" --base "${base}" --head "${local_sha}"; then
            rc=1
        fi
    done
    return "${rc}"
}

# --- Main --------------------------------------------------------------------

main() {
    local root sha engine
    root="$(repo_root)"
    sha="$(pinned_sha "${root}")"
    engine="$(ensure_engine "${sha}")"
    if ! judge_push "${root}" "${engine}"; then
        echo "adhere-pre-push: the adherence verdict is lowered or not run; fix the findings above" >&2
        return 1
    fi
}

main "$@"
