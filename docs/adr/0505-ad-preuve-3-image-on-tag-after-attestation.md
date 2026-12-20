---
status: accepted
date: 2026-12-18
decision-makers: mandataire (adestia-docs-regime)
---

# AD-preuve-3 — The image is built on a `v*` tag only, after the attestation is checked

## Context and problem

Nothing pulls an image from `main`: the chain deploys by tag, and the deployment repository pins a
released version for each application. An image built on every push proves nothing.

## Decision

`docker-publish.yml` runs on `tags: ['v*']` and `workflow_dispatch`, with no `push: branches` and
no `pull_request`, and no `type=ref,event=branch` tag (`:main`). A first job `attestation`
(`permissions: statuses: read`, checkout with `fetch-depth: 2`) runs the contract's loop:
`tests-complets` is `success` on the tagged commit or on a parent of the same tree, else the job
fails naming `attester --publier`; the `build` job needs it. The `sha-` tag stays: a tag build is
by definition on a commit. `ecart:` is not declared: Adestia refuses nothing on a stable tag.

## Consequences

- Good: a released image is one whose commit is attested.
- Bad: no image exists for an unreleased commit; `docker-compose.yml` names `:latest` only in a
  comment.

## More information

`docs/systemes/outillage.md`; AD-niveaux-5 (the shape of the status the job accepts).
