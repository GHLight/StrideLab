# HelpRun — Beta v1.1

UI candidate implementation based on approved flat H/running-track mark and four-page mockup.

- Palette: #2E4558, #547086, #E8EDF2, #FAFBFC. Hard-edged 4dp-equivalent controls, 6dp panels and 48dp primary actions.
- Retain package identity lab.stridelab, persistent data keys, existing map providers and all simulation/export logic. Version 1.1-beta with CI build suffix. The new icon is a vector approximation; compare with approved mockup on device before final approval.
- Existing map controls and progressive configuration, analysis, file navigation are retained; do not imply unimplemented live tracking, new training plans or membership functionality. Synthetic data labels and protocol unchanged.
- This commit is visual implementation, not final device acceptance. Require build, lint, browser tests and emulator verification before release. Further interaction restructuring and exact vector logo refinement are pending.

## Branding and signing policy
- Display the product name as HelpRun in English only, including launcher and application headers. Chinese localization of interface text remains supported. Internal package and legacy storage identities remain unchanged.
- HelpRun Beta distributable packages use a dedicated signing identity, not the old StrideLab/debug certificate. Dedicated test signing certificate SHA-256: 9458a3d98c12b80cb7930857e5eca8199911aa38dc82905579f9d2c09ca421fb. Keep the encrypted signing key outside the repository; CI debug artifacts remain independently signed unless a secure signing process is configured. Do not regenerate the distribution key per build. Existing installs signed with another certificate cannot be updated in place.
