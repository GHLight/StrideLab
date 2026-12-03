# HelpRun R3 recovery record

The user designated HelpRun-Beta-v1.1-reference-R3.apk as the authoritative functional recovery reference. It is distinct from Build 203, which is the source checkpoint underlying this branch. The regressed R2-V8 preview is not an approved baseline.

## Evidence
See R3-baseline.json for the locally reverified APK and entry hashes, evidence ZIP checksum, and observed asset differences. The original APK and evidence ZIP are retained locally; their binary contents are NOT included in this commit. The APK's ZIP integrity and archived copy equality passed, but signature verification and Android device testing have not been performed.

## Recovery status
- [x] Preserve the user-supplied APK without modification.
- [x] Verify the evidence copy and internal entry hashes.
- [x] Record the baseline identity and its relation to Build 203.
- [ ] Back up original binary in authorized durable storage and verify the remote checksum.
- [ ] Reconcile the source with the user-designated reference; do not claim that Build 203 is R3.
- [ ] Review authorized functional requirements and retain transparent synthetic-data provenance.
- [ ] Verify a clean build, signing identity, runtime screenshots and regression tests for an approved release.
- [ ] Record source commit, artifact checksum and test evidence together before release.

No application source, signing private key, APK, default branch or development branch is changed by this documentation commit. No build or release is authorized by this record.
