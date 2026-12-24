# Motion report

Per scene:

| Check | Result | Evidence |
| --- | --- | --- |
| Progress at 0 / 25 / 50 / 75 / 100%, down and up | pass, fail, not tested | |
| Held scene enters and releases without a jump | | |
| Slow, fast and reverse recordings | | |
| Reload, anchor, back and forward | | |
| Resize across the breakpoint | | |
| Keyboard, focus and touch emulation | | |
| Reduced motion at load, and changed while open | | |
| Without JavaScript | | |
| Cleanup after repeated navigation | | |

**Measured**: route JavaScript, LCP, CLS, INP, frame times (median, 95th, worst), with machine, browser, build, throttling and sample count. Compare with the same page without motion.

**Opinion**: whether the motion explains anything, pacing, what to cut. Name the moment in the recording.

**`/review-animations`**: run by a person, or not run.

**Not tested**, and why. Real phones, 120Hz screens, screen readers and other engines are usually on that list.
