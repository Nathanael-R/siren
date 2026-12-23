# Robot measurement plan

Scenario: a whole scripted reply with a list, a sixty-line answer at 40 words per second, and ten minutes of thinking, with tilt on.

- Baseline release measurement: **not performed**
- Bottleneck: **unknown pending measurement**. The likely ones are the layered torch beam and React renders while words are revealed.
- Change made after measurement: **none**
- Post-change result: **not available**
- Remaining uncertainty: picture recording cost on the UI thread, garbage from one picture per frame, text layout cost while streaming, and sensor battery cost
