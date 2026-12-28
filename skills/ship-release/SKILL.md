---
name: ship-release
description: Prepares and carries out a release with checks, versioning, configuration, monitoring and a tested rollback. Use when deploying, publishing a package, setting up CI/CD, or asking whether something is ready for production.
license: Proprietary
---

# Ship a release

Do not deploy, publish or push a tag unless the user has asked for that release.

## Ready?

- [ ] `verify-before-done` passes on the exact commit that will ship.
- [ ] CI passes from a clean checkout, not only on this machine.
- [ ] Changes since the last release are listed, with anything that breaks users marked.
- [ ] New settings and secrets exist in the target environment. Compare names, not values.
- [ ] Database changes work with both the old and the new code.
- [ ] Known vulnerabilities in dependencies have been looked at.
- [ ] You know who will notice if it breaks, and how: errors, latency, a key user action.
- [ ] The rollback is written down and has been tried.

Report open items as open. "Ready except for X" is more useful than "ready".

## Carry it out

1. Split the steps into what the pipeline does and what a person must do, such as DNS, secrets and approvals.
2. Release to the smallest audience you can first.
3. Check the live system by using it. A finished deploy is not proof that it works.
4. Decide beforehand what result means rolling back. Then do not debate it.

## CI/CD

- Run the same commands as `.companybraincrew/config.json`, so local and CI results agree.
- Pin action and image versions. Give the pipeline's token the least access that works.
- Keep secrets in the platform's store, and away from builds of outside pull requests.

## Afterwards

Record the version, the time and any surprises. Turn each surprise into a check.
