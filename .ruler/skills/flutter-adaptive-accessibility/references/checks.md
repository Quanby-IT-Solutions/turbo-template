# Adaptive and accessibility checks

These are test cases, not breakpoints. Pick the ones the screen can meet, and list the rest as not tested.

| Case | Logical size | Look for |
| --- | --- | --- |
| Compact phone | 320 × 568, 360 × 640 | Overflow, buttons pushed off screen |
| Typical phone | 390 × 844, 430 × 932 | Balance, reach |
| Landscape phone | 844 × 390 | Keyboard plus field, short height |
| Tablet | 600 × 960, 840 × 1200, 1200 × 840 | Stretched text and lists, unused space |
| Split screen or fold | A third or half of a tablet | State kept while resizing |

For each size that matters: text at 1x and 2x, light and dark, keyboard open if there is a field.

In a widget test:

```dart
testWidgets('todos meets the tap target, label and contrast guidelines', (tester) async {
  tester.view.physicalSize = const Size(1080, 1920); // 360 x 640 at 3x
  tester.view.devicePixelRatio = 3;
  tester.platformDispatcher.textScaleFactorTestValue = 2;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearAllTestValues);
  final semantics = tester.ensureSemantics();

  // pumpWidget with ProviderScope overrides and the real theme, not a bare MaterialApp.

  expect(tester.takeException(), isNull); // no overflow
  await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
  await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
  await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
  await expectLater(tester, meetsGuideline(textContrastGuideline));
  semantics.dispose();
});
```

`test/auth_large_text_test.dart` and `test/password_toggle_semantics_test.dart` are examples in this app.

With a screen reader, on a device:

| Step | Expect |
| --- | --- |
| Swipe through the screen | Each item once, in reading order, with role and state |
| Finish the main task without looking | Possible |
| Cause an error | It is announced, and focus can reach it |
| Open and close a dialog or sheet | Focus goes in, and comes back |
| Do what a swipe or long press does | Possible another way |

Record the device, OS version, reader (TalkBack or VoiceOver), and who did it.
