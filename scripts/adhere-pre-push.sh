#!/usr/bin/env bash
# adhere-pre-push.sh -- the adherence gate before a push leaves the laptop.
#
# Judges each pushed commit against its merge-base with origin/main using
# the adherence engine pinned in .github/workflows/gate.yml (tools_ref),
# installed as CI installs it: analyzers from their locks, uv frozen. It
# catches the rule-based findings before CI does. It is not CI's verdict:
# the laptop stage binds no judge, so judged checks are coverage here, and
# it reads no reviews. Lowered and not run fail the push; inconclusive
# passes, as in CI. CI's adherence job, which `gate` needs, is the
# required gate.
#
# The engine is fetched once per pin into the per-user data dir, never into
# this checkout, and is trusted only after a complete install.
#
# Called by .husky/pre-push with git's pre-push stdin.

set -euo pipefail

# --- Helpers -----------------------------------------------------------------

fail() {
    echo "adhere-pre-push: $*" >&2
    return 1
}

repo_root() {
    git rev-parse --path-format=absolute --show-toplevel
}

pinned_sha() {
    local root="$1"
    local sha
    sha="$(sed -n 's/^ *tools_ref: *\([0-9a-f]\{40\}\) *$/\1/p' "${root}/.github/workflows/gate.yml" | head -n 1)"
    [[ -n "${sha}" ]] || fail "no tools_ref pin in .github/workflows/gate.yml"
    printf '%s\n' "${sha}"
}

engine_dir() {
    local sha="$1"
    printf '%s\n' "${XDG_DATA_HOME:-${HOME}/.local/share}/tedious-gm-mcp/adherence/${sha}"
}

# Fetch and install into a private directory, then rename it into place:
# an interrupted install never leaves a directory that looks complete.
install_engine() {
    local sha="$1" dir="$2"
    local tmp="${dir}.tmp.$$"
    rm -rf "${tmp}"
    mkdir -p "${tmp}"
    git -C "${tmp}" init -q
    git -C "${tmp}" fetch -q --depth 1 https://github.com/9atatimer/workflows.git "${sha}" \
        || { rm -rf "${tmp}"; fail "cannot fetch the adherence engine at ${sha}"; }
    git -C "${tmp}" checkout -q FETCH_HEAD
    npm ci --ignore-scripts --silent --prefix "${tmp}/adherence/node" \
        || { rm -rf "${tmp}"; fail "cannot install the engine's node analyzers"; }
    if ! mv "${tmp}" "${dir}" 2>/dev/null; then
        # Another push installed it first; keep theirs.
        rm -rf "${tmp}"
    fi
}

ensure_engine() {
    local sha="$1"
    local dir
    dir="$(engine_dir "${sha}")"
    if [[ ! -x "${dir}/bin/adhere" ]]; then
        echo "adhere-pre-push: installing the adherence engine at ${sha}" >&2
        mkdir -p "$(dirname "${dir}")"
        install_engine "${sha}" "${dir}"
    fi
    printf '%s\n' "${dir}"
}

is_commit() {
    local root="$1" sha="$2"
    git -C "${root}" cat-file -e "${sha}^{commit}" 2>/dev/null
}

judge_push() {
    local root="$1" engine="$2"
    local local_ref local_sha base rc=0
    git -C "${root}" fetch -q origin main || fail "cannot fetch origin/main to find each push's base"
    # git's pre-push stdin: <local ref> <local sha> <remote ref> <remote sha>.
    while read -r local_ref local_sha _ _; do
        # A deleted ref pushes nothing; a tag of a tree or blob has no history.
        if [[ "${local_sha}" =~ ^0+$ ]] || ! is_commit "${root}" "${local_sha}"; then
            continue
        fi
        if ! base="$(git -C "${root}" merge-base origin/main "${local_sha}")"; then
            echo "adhere-pre-push: ${local_ref} shares no history with origin/main" >&2
            rc=1
            continue
        fi
        if [[ "${base}" == "${local_sha}" ]]; then
            continue
        fi
        echo "adhere-pre-push: judging ${local_ref} (${local_sha:0:12}) against ${base:0:12}" >&2
        # The engine must not read the ref lines still waiting on stdin.
        if ! UV_FROZEN=1 "${engine}/bin/adhere" judge --root "${root}" --base "${base}" --head "${local_sha}" </dev/null; then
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
    judge_push "${root}" "${engine}" \
        || fail "the adherence verdict is lowered or not run; fix the findings above"
}

main "$@"
