# Studio measurement plan

Scenario: the Studio screen with everything running, a ten-minute voice call, and twenty small `HaloSpinner`s in a list.

- Baseline release measurement: **not performed**
- Bottleneck: **unknown pending measurement**. The likely ones are the voice call's noise and one Skia canvas per spinner.
- Change made after measurement: **none**
- Post-change result: **not available**
- Remaining uncertainty: GPU cost on mid-range Android, canvas count limits, delay between a tap and its sound, and battery cost of a long call
