import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';
import 'package:mobile/core/theme/track_colors.dart';
import 'package:mobile/shared/widgets/turbo_mark.dart';

/// Shown only while the launch's first session check runs.
///
/// Without it the router had to pick a screen before it knew who was signed
/// in, so it showed /login and then jumped to Home for a signed-in user. The
/// native launch screen has the same color, so the mark seems to start moving
/// on it; no text, because there is nothing for the user to do yet.
class StartupScreen extends StatefulWidget {
  const StartupScreen({super.key});

  @override
  State<StartupScreen> createState() => _StartupScreenState();
}

class _StartupScreenState extends State<StartupScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _lap = AnimationController(
    vsync: this,
    duration: AppMotion.durationLap,
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (prefersReducedMotion(context)) {
      _lap.stop();
    } else if (!_lap.isAnimating) {
      _lap.repeat();
    }
  }

  @override
  void dispose() {
    _lap.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: TrackColors.of(context).track,
        body: Center(
          child: Semantics(
            label: 'Loading',
            child: AnimatedBuilder(
              animation: _lap,
              builder: (context, _) => TurboMark(
                size: 96,
                progress: 0.3 + Curves.easeInOutCubic.transform(_lap.value),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
