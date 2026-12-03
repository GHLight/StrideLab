# File organization and recovery inventory — 2026-12-03

The local archive referenced by organization-inventory.json contains copies of existing files, sorted into six sections. The original user-designated Reference R3 APK remains the functional reference, not a recovered source tree.

- 01_authoritative: original R3 APK and preservation evidence.
- 02_recovery: local Git bundle and reference screenshots. The bundle contains isolated R2/V8 frontend history, not the full R3 source.
- 03_history: separate CI, UI-R, Reference-R, Remake and branding series. Version numbers across series are not comparable.
- 04_evidence: screenshots, with duplicate capture references in the local index.
- 05_design: references, research and prototypes; V8 patch is an isolated experiment, not a release.
- 06_quarantine: regressed R2-V8 preview; not approved for distribution.

The local FILE_INDEX.csv records original path, archived path, bytes, SHA-256, and action. The archive's CRC and each indexed archived file hash were checked. Signing private material was excluded and left in its original location; it must not be committed or shared. Existing files were not deleted or modified.

Unresolved: complete R3 source and Reference R4 source/APK are missing; UI-R4 is not Reference R4. Build 203 is a prior source checkpoint, not R3. The archive and full CSV are not uploaded to GitHub; this commit records inventory metadata and rules only. No app code, signing material, main or development branch is modified. No APK build or Android device acceptance was performed.
