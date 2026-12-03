#!/usr/bin/env bash
# adhere-pre-push.test.sh -- runs scripts/adhere-pre-push.sh as a real
# pre-push hook and checks that installing the engine leaves the pushing
# repository alone (Issue#76).
#
# A local stand-in for the engine repository serves the pinned commit, so
# the test needs no network. Everything lives in one temporary directory.

set -euo pipefail

# --- Helpers -----------------------------------------------------------------

SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/adhere-pre-push.sh"
# File scope: the EXIT trap reads it after main has returned.
TMP=""

fail() {
    echo "FAIL: $*" >&2
    exit 1
}

quiet_git() {
    git -c init.defaultBranch=main -c user.name=test -c user.email=test@example.invalid "$@"
}

make_engine() {
    local dir="$1"
    mkdir -p "${dir}/bin" "${dir}/adherence/node"
    # The stand-in engine reports each repository-local git variable it was
    # handed. The test pushes with `git -c`, so the hook gets
    # GIT_CONFIG_PARAMETERS as well as GIT_DIR.
    cat > "${dir}/bin/adhere" <<'ENGINE'
#!/usr/bin/env bash
leaked=0
for v in $(git rev-parse --local-env-vars) GIT_CEILING_DIRECTORIES; do
    [[ -n "${!v:-}" ]] && { echo "engine got ${v}" >&2; leaked=$((leaked + 1)); }
done
echo "engine git env: ${leaked}" >&2
echo "verdict: held" >&2
ENGINE
    chmod +x "${dir}/bin/adhere"
    printf '{"name":"node","version":"0.0.0","private":true}\n' > "${dir}/adherence/node/package.json"
    # From inside the folder: with --prefix, npm records the folder as a
    # file: dependency of the current directory instead.
    (cd "${dir}/adherence/node" && npm install --package-lock-only --silent >&2)
    quiet_git -C "${dir}" init -q
    quiet_git -C "${dir}" add -A
    quiet_git -C "${dir}" commit -q -m engine
    quiet_git -C "${dir}" config uploadpack.allowAnySHA1InWant true
    quiet_git -C "${dir}" rev-parse HEAD
}

# A clone with a linked worktree on branch `feature`, pushed from the
# worktree: there git hands the hook an absolute GIT_DIR, the case that
# reached the pushing repository (Issue#76).
make_repo() {
    local dir="$1" remote="$2" pin="$3" worktree="$4"
    quiet_git init -q --bare "${remote}"
    quiet_git init -q "${dir}"
    mkdir -p "${dir}/.github/workflows" "${dir}/scripts"
    printf 'jobs:\n  adherence:\n    with:\n      tools_ref: %s\n' "${pin}" > "${dir}/.github/workflows/gate.yml"
    cp "${SCRIPT}" "${dir}/scripts/adhere-pre-push.sh"
    quiet_git -C "${dir}" add -A
    quiet_git -C "${dir}" commit -q -m base
    quiet_git -C "${dir}" remote add origin "${remote}"
    quiet_git -C "${dir}" push -q origin main
    printf '#!/usr/bin/env bash\nexec bash scripts/adhere-pre-push.sh\n' > "${dir}/.git/hooks/pre-push"
    chmod +x "${dir}/.git/hooks/pre-push"
    quiet_git -C "${dir}" worktree add -q -b feature "${worktree}"
    echo change > "${worktree}/change.txt"
    quiet_git -C "${worktree}" add change.txt
    quiet_git -C "${worktree}" commit -q -m change
}

new_commit() {
    local repo="$1" name="$2"
    echo "${name}" > "${repo}/${name}.txt"
    quiet_git -C "${repo}" add "${name}.txt"
    quiet_git -C "${repo}" commit -q -m "${name}"
}

# --- Main --------------------------------------------------------------------

main() {
    local tmp engine pin repo head_before
    TMP="$(mktemp -d)"
    tmp="${TMP}"
    # KEEP=1 leaves the directory behind to inspect a failure.
    trap '[[ -n "${KEEP:-}" ]] || rm -rf "${TMP:-}"' EXIT
    engine="${tmp}/engine"
    repo="${tmp}/worktree"
    pin="$(make_engine "${engine}")"
    make_repo "${tmp}/clone" "${tmp}/remote.git" "${pin}" "${repo}"
    head_before="$(git -C "${repo}" rev-parse HEAD)"

    local pushed=0
    XDG_DATA_HOME="${tmp}/data" ADHERE_ENGINE_URL="file://${engine}" \
        quiet_git -C "${repo}" push -q origin feature 2>"${tmp}/push.log" || pushed=$?

    # The pushing repo first: the damage matters more than the push.
    [[ "$(git -C "${repo}" rev-parse HEAD)" == "${head_before}" ]] || fail "the hook moved the pushing repo's HEAD"
    [[ "$(git -C "${repo}" symbolic-ref --short HEAD 2>/dev/null)" == "feature" ]] || fail "the hook detached the pushing repo's HEAD"
    [[ -z "$(git -C "${repo}" status --porcelain)" ]] || fail "the hook changed the pushing repo's index or work tree"
    [[ "$(git -C "${repo}" rev-parse --is-shallow-repository)" == "false" ]] || fail "the hook marked the pushing repo shallow"
    # A git init under the worktree's GIT_DIR re-initialises the clone as bare (#106).
    [[ "$(git --git-dir="${tmp}/clone/.git" config --bool core.bare)" == "false" ]] || fail "the hook made the pushing repo's clone bare"
    git -C "${repo}" cat-file -e "${pin}" 2>/dev/null && fail "the hook fetched the engine into the pushing repo"
    [[ "${pushed}" -eq 0 ]] || { cat "${tmp}/push.log" >&2; fail "the push through the hook failed"; }
    [[ -x "${tmp}/data/tedious-gm-mcp/adherence/${pin}/bin/adhere" ]] || fail "the engine was not installed in the data dir"
    grep -q "judging refs/heads/feature" "${tmp}/push.log" || fail "the hook did not judge the pushed branch"
    grep -q "engine git env: 0" "${tmp}/push.log" || fail "the engine ran with the hook's git variables"
    echo "ok: the pre-push hook installs the engine without touching the pushing repo"

    # An engine that cannot be fetched stops the push before any judging.
    # A new commit, so git has something to push and runs the hook.
    new_commit "${repo}" missing
    pushed=0
    XDG_DATA_HOME="${tmp}/data-missing" ADHERE_ENGINE_URL="file://${tmp}/no-such-engine" \
        quiet_git -C "${repo}" push -q origin feature 2>"${tmp}/push-missing.log" || pushed=$?
    [[ "${pushed}" -ne 0 ]] || fail "a push went through with no engine"
    grep -q "cannot fetch the adherence engine" "${tmp}/push-missing.log" || fail "the hook did not say the engine could not be fetched"
    grep -q "judging" "${tmp}/push-missing.log" && fail "the hook judged with no engine installed"
    echo "ok: an engine that cannot be fetched stops the push before judging"

    # An incomplete engine directory, left by an older hook, is replaced,
    # not trusted, and the new engine is not nested inside it.
    local partial="${tmp}/data-partial/tedious-gm-mcp/adherence/${pin}"
    mkdir -p "${partial}"
    echo junk > "${partial}/junk"
    new_commit "${repo}" partial
    pushed=0
    XDG_DATA_HOME="${tmp}/data-partial" ADHERE_ENGINE_URL="file://${engine}" \
        quiet_git -C "${repo}" push -q origin feature 2>"${tmp}/push-partial.log" || pushed=$?
    [[ "${pushed}" -eq 0 ]] || { cat "${tmp}/push-partial.log" >&2; fail "the push failed over an incomplete engine"; }
    [[ -x "${partial}/bin/adhere" ]] || fail "the incomplete engine was not replaced"
    [[ ! -e "${partial}/junk" ]] || fail "the incomplete engine's files were kept"
    echo "ok: an incomplete engine directory is replaced"

    # tools_ref may name a branch of the engine repository, as gate.yml does
    # with `main`: the hook resolves it to that branch's commit and installs
    # the engine at that commit, as CI runs it.
    printf 'jobs:\n  adherence:\n    with:\n      tools_ref: main\n' > "${repo}/.github/workflows/gate.yml"
    quiet_git -C "${repo}" add .github/workflows/gate.yml
    quiet_git -C "${repo}" commit -q -m "follow main"
    pushed=0
    XDG_DATA_HOME="${tmp}/data-branch" ADHERE_ENGINE_URL="file://${engine}" \
        quiet_git -C "${repo}" push -q origin feature 2>"${tmp}/push-branch.log" || pushed=$?
    [[ "${pushed}" -eq 0 ]] || { cat "${tmp}/push-branch.log" >&2; fail "the push failed with tools_ref naming a branch"; }
    [[ -x "${tmp}/data-branch/tedious-gm-mcp/adherence/${pin}/bin/adhere" ]] || fail "the branch was not resolved to its commit"
    echo "ok: a tools_ref naming a branch installs the engine at that branch's commit"
}

main "$@"
