import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import 'package:mobile/core/motion/reduced_motion.dart';
import 'package:mobile/core/theme/app_styles.dart';

/// Lets the rows of a list slide to where they moved instead of jumping.
///
/// Call [capture] just before the order changes. Each mounted [Reflow] then
/// compares its place after layout with the one remembered and springs across
/// the difference. A row that moves again on the way starts from where it is.
class ReflowScope {
  final _rows = <_ReflowState>{};

  /// True until the frame that shows the new order has been laid out.
  bool _changing = false;

  void capture() {
    _changing = true;
    for (final row in _rows) {
      row._remember();
    }
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _changing = false;
      for (final row in _rows.toList()) {
        row._settle();
      }
    });
  }
}

class Reflow extends StatefulWidget {
  const Reflow({super.key, required this.scope, required this.child});

  final ReflowScope scope;
  final Widget child;

  @override
  State<Reflow> createState() => _ReflowState();
}

class _ReflowState extends State<Reflow> with TickerProviderStateMixin {
  late final AnimationController _offset = AnimationController.unbounded(
    vsync: this,
    value: 0,
  );

  /// A row that joins a list already on screen fades in while the others make
  /// room for it.
  late final AnimationController _shown = AnimationController(
    vsync: this,
    duration: AppMotion.durationStandard,
    value: widget.scope._changing ? 0 : 1,
  );
  double? _before;

  double? get _top {
    final box = context.findRenderObject();
    return box is RenderBox && box.attached && box.hasSize
        ? box.localToGlobal(Offset.zero).dy
        : null;
  }

  void _remember() {
    final top = _top;
    _before = top == null ? null : top + _offset.value;
  }

  void _settle() {
    final before = _before;
    _before = null;
    final now = mounted ? _top : null;
    if (before == null || now == null || prefersReducedMotion(context)) return;
    final distance = before - now;
    if (distance.abs() < 0.5) return;
    _offset.animateWith(
      SpringSimulation(
        AppMotion.settleSpring,
        distance,
        0,
        _offset.velocity,
        tolerance: const Tolerance(distance: 0.3, velocity: 1),
      ),
    );
  }

  @override
  void initState() {
    super.initState();
    widget.scope._rows.add(this);
    if (_shown.value < 1) _shown.forward();
  }

  @override
  void dispose() {
    widget.scope._rows.remove(this);
    _offset.dispose();
    _shown.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _offset,
    builder: (context, child) =>
        Transform.translate(offset: Offset(0, _offset.value), child: child),
    child: FadeTransition(opacity: _shown, child: widget.child),
  );
}
