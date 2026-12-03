#!/usr/bin/env bash
# adhere-pre-push.sh -- the adherence gate before a push leaves the laptop.
#
# Judges each pushed commit against its merge-base with origin/main using
# the adherence engine .github/workflows/gate.yml names (tools_ref),
# installed as CI installs it: analyzers from their locks, uv frozen. It
# catches the rule-based findings before CI does. It is not CI's verdict:
# the laptop stage binds no judge, so judged checks are coverage here, and
# it reads no reviews. Lowered and not run fail the push; inconclusive
# passes, as in CI. CI's adherence job, which `gate` needs, is the
# required gate.
#
# The engine is fetched once per commit into the per-user data dir, never into
# this checkout, and is trusted only after a complete install.
#
# Called by .husky/pre-push with git's pre-push stdin.

set -euo pipefail
# A failure inside "$(...)" must stop the hook too.
shopt -s inherit_errexit

# --- Helpers -----------------------------------------------------------------

# Git hands a hook GIT_DIR (absolute in a worktree) and its siblings; left
# set, `git -C <engine dir>` acts on the pushing repository instead
# (Issue#76). Run anything that is not about the pushing repository -- the
# engine's git, npm, the engine itself -- without every variable git names
# as repository-local, `git -c` settings included.
without_git_env() {
    local vars=() unset=() v
    mapfile -t vars < <(git rev-parse --local-env-vars)
    for v in "${vars[@]}" GIT_CEILING_DIRECTORIES; do
        unset+=(-u "${v}")
    done
    env "${unset[@]}" "$@"
}

engine_git() {
    without_git_env git "$@"
}

fail() {
    echo "adhere-pre-push: $*" >&2
    return 1
}

repo_root() {
    git rev-parse --path-format=absolute --show-toplevel
}

engine_url() {
    printf '%s\n' "${ADHERE_ENGINE_URL:-https://github.com/9atatimer/workflows.git}"
}

# The engine commit CI runs: tools_ref in gate.yml, either a commit or a
# branch of the engine repository (`main`), resolved to the commit it
# names now.
engine_sha() {
    local root="$1"
    local ref sha
    ref="$(sed -n 's/^ *tools_ref: *\([^ ]*\) *$/\1/p' "${root}/.github/workflows/gate.yml" | sed -n 1p)"
    [[ -n "${ref}" ]] || { fail "no tools_ref in .github/workflows/gate.yml"; return 1; }
    if [[ "${ref}" =~ ^[0-9a-f]{40}$ ]]; then
        printf '%s\n' "${ref}"
        return 0
    fi
    sha="$(engine_git ls-remote "$(engine_url)" "refs/heads/${ref}" | cut -f1)" \
        || { fail "cannot read branch ${ref} of the adherence engine"; return 1; }
    [[ "${sha}" =~ ^[0-9a-f]{40}$ ]] || { fail "the adherence engine has no branch ${ref}"; return 1; }
    printf '%s\n' "${sha}"
}

engine_dir() {
    local sha="$1"
    printf '%s\n' "${XDG_DATA_HOME:-${HOME}/.local/share}/tedious-gm-mcp/adherence/${sha}"
}

# Fetch and install into a private directory, then rename it into place:
# an interrupted install never leaves a directory that looks complete.
#
# It runs on the left of `||`, where bash ignores `set -e`, so every step
# returns on failure explicitly.
install_engine() {
    local sha="$1" dir="$2"
    local tmp="${dir}.tmp.$$"
    rm -rf "${tmp}"
    mkdir -p "${tmp}" || return 1
    engine_git -C "${tmp}" init -q || { rm -rf "${tmp}"; fail "cannot create ${tmp}"; return 1; }
    engine_git -C "${tmp}" fetch -q --depth 1 "$(engine_url)" "${sha}" \
        || { rm -rf "${tmp}"; fail "cannot fetch the adherence engine at ${sha}"; return 1; }
    engine_git -C "${tmp}" checkout -q FETCH_HEAD \
        || { rm -rf "${tmp}"; fail "cannot check out the adherence engine at ${sha}"; return 1; }
    # From inside the folder: `npm ci --prefix` fails the lockfile check when
    # the current directory has no package.json of its own.
    (cd "${tmp}/adherence/node" && without_git_env npm ci --ignore-scripts --silent) \
        || { rm -rf "${tmp}"; fail "cannot install the engine's node analyzers"; return 1; }
    if [[ -x "${dir}/bin/adhere" ]]; then
        # Another push installed it first; keep theirs.
        rm -rf "${tmp}"
        return 0
    fi
    # Whatever is there is not a complete engine. Clear it first: `mv` onto an
    # existing directory would nest this one inside it.
    rm -rf "${dir}"
    mv "${tmp}" "${dir}" || { rm -rf "${tmp}"; fail "cannot move the engine into ${dir}"; return 1; }
}

ensure_engine() {
    local sha="$1"
    local dir
    dir="$(engine_dir "${sha}")"
    if [[ ! -x "${dir}/bin/adhere" ]]; then
        echo "adhere-pre-push: installing the adherence engine at ${sha}" >&2
        mkdir -p "$(dirname "${dir}")"
        install_engine "${sha}" "${dir}" || return 1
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
    git -C "${root}" fetch -q origin main || { fail "cannot fetch origin/main to find each push's base"; return 1; }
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
        # The engine must not read the ref lines still waiting on stdin, and
        # finds the repository from --root, not from the hook's GIT_DIR.
        if ! UV_FROZEN=1 without_git_env "${engine}/bin/adhere" judge --root "${root}" --base "${base}" --head "${local_sha}" </dev/null; then
            rc=1
        fi
    done
    return "${rc}"
}

# --- Main --------------------------------------------------------------------

main() {
    local root sha engine
    root="$(repo_root)"
    sha="$(engine_sha "${root}")"
    engine="$(ensure_engine "${sha}")"
    judge_push "${root}" "${engine}" \
        || fail "the adherence verdict is lowered or not run; fix the findings above"
}

main "$@"
