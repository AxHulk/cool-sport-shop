
## Deploy (reg.ru via GitHub Actions FTP)
- Any package.json dependency change must be followed by `npm install` and committing package-lock.json — CI runs `npm ci`, which fails on a mismatched lockfile and blocks the FTP deploy.
- Site images live in src/assets (or public/) as real files, never Lovable Assets pointers — `/__l5e/` URLs only resolve on Lovable hosting, not on reg.ru.
