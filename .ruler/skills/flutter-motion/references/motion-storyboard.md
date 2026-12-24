# Motion storyboard

One per animation, before code.

| Field | Answer |
| --- | --- |
| Name | |
| Purpose | What the person understands because it moves |
| Trigger | State change, scroll position, gesture, or route |
| Moves | Elements, which one leads, and what stays still |
| From and to | Values at the start and the end |
| Timing | Duration and curve from `AppMotion`, a spring, or a scroll range in logical pixels |
| Interruption | Tapped again, reversed, or left halfway |
| Scroll and gestures | Which gesture owns the drag. Is the scroll position kept? |
| Reduced motion | What happens instead, on Android and iOS |
| Large text and small screens | Does it still fit? A simpler version? |
| Lifecycle | Who creates and disposes it. Background, resume, tab change |
| Haptics | None, or which one, once, at which moment |
| Accepted when | The test and the recording that would fail if it broke |

Then look at the whole screen: does reading or tapping ever wait? Do two things compete? Does anything only decorate a routine task? Cut it.
