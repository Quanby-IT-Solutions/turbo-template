import 'package:flutter/material.dart';
import 'package:mobile/core/theme/app_styles.dart';

class AppTextField extends StatefulWidget {
  final TextEditingController? controller;
  final String labelText;
  final Widget? prefixIcon;
  final Widget? suffixIcon;
  final bool obscureText;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final Iterable<String>? autofillHints;
  final String? Function(String?)? validator;
  final void Function(String)? onFieldSubmitted;
  final bool autofocus;
  final String? hintText;
  final TextCapitalization textCapitalization;

  const AppTextField({
    super.key,
    this.controller,
    required this.labelText,
    this.prefixIcon,
    this.suffixIcon,
    this.obscureText = false,
    this.keyboardType,
    this.textInputAction,
    this.autofillHints,
    this.validator,
    this.onFieldSubmitted,
    this.autofocus = false,
    this.hintText,
    this.textCapitalization = TextCapitalization.none,
  });

  @override
  State<AppTextField> createState() => _AppTextFieldState();
}

class _AppTextFieldState extends State<AppTextField> {
  final FocusNode _focusNode = FocusNode();
  final FocusNode _suffixNode = FocusNode(
    canRequestFocus: false,
    skipTraversal: true,
  );
  bool _isFocused = false;

  @override
  void initState() {
    super.initState();
    _focusNode.addListener(_onFocusChanged);
  }

  void _onFocusChanged() => setState(() => _isFocused = _focusNode.hasFocus);

  /// "Next" on the keyboard means the next field, not the button inside this
  /// one. Tab on a hardware keyboard still stops at that button.
  void _toNextField() {
    _suffixNode.descendantsAreTraversable = false;
    _focusNode.nextFocus();
    _suffixNode.descendantsAreTraversable = true;
  }

  @override
  void dispose() {
    _focusNode
      ..removeListener(_onFocusChanged)
      ..dispose();
    _suffixNode.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;

    InputBorder border(Color color, double width) =>
        _FieldBorder(BorderSide(color: color, width: width));

    // The framework draws and announces the error, so a screen reader hears it
    // with the field it belongs to.
    return TextFormField(
      controller: widget.controller,
      focusNode: _focusNode,
      autofocus: widget.autofocus,
      obscureText: widget.obscureText,
      keyboardType: widget.keyboardType,
      textInputAction: widget.textInputAction,
      textCapitalization: widget.textCapitalization,
      autofillHints: widget.autofillHints,
      style: theme.textTheme.bodyLarge,
      decoration: InputDecoration(
        labelText: widget.labelText,
        hintText: widget.hintText,
        prefixIcon: widget.prefixIcon,
        prefixIconColor: _isFocused ? colors.primary : colors.onSurfaceVariant,
        suffixIcon: widget.suffixIcon == null
            ? null
            : Focus(
                focusNode: _suffixNode,
                // The button describes itself.
                includeSemantics: false,
                child: widget.suffixIcon!,
              ),
        suffixIconColor: colors.onSurfaceVariant,
        filled: true,
        fillColor: _isFocused
            ? colors.surfaceContainerLow
            : colors.surfaceContainer,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.s20,
          vertical: 9,
        ),
        enabledBorder: border(Colors.transparent, 1),
        focusedBorder: border(colors.primary, 2),
        errorBorder: border(colors.error, 1.5),
        focusedErrorBorder: border(colors.error, 2),
        labelStyle: theme.textTheme.bodyLarge?.copyWith(
          color: colors.onSurfaceVariant,
        ),
        // Material draws the floating label at three quarters of this size.
        floatingLabelStyle: theme.textTheme.bodyLarge?.copyWith(
          fontSize: 17,
          fontWeight: FontWeight.w600,
          color: _isFocused ? colors.primary : colors.onSurfaceVariant,
        ),
        errorMaxLines: 3,
        errorStyle: theme.textTheme.labelMedium?.copyWith(color: colors.error),
      ),
      validator: widget.validator,
      onEditingComplete:
          widget.suffixIcon != null &&
              widget.textInputAction == TextInputAction.next
          ? _toNextField
          : null,
      onFieldSubmitted: widget.onFieldSubmitted,
    );
  }
}

/// A rounded outline that keeps the floating label inside the field.
///
/// Material moves the label onto the line of an outlined field and cuts a gap
/// for it, which does not work on a filled one.
class _FieldBorder extends OutlineInputBorder {
  _FieldBorder(BorderSide side)
    : super(borderSide: side, borderRadius: AppRadii.mediumRadius);

  @override
  bool get isOutline => false;

  @override
  void paint(
    Canvas canvas,
    Rect rect, {
    double? gapStart,
    double gapExtent = 0.0,
    double gapPercentage = 0.0,
    TextDirection? textDirection,
  }) => super.paint(canvas, rect, textDirection: textDirection);

  @override
  ShapeBorder? lerpFrom(ShapeBorder? a, double t) => a is _FieldBorder
      ? _FieldBorder(BorderSide.lerp(a.borderSide, borderSide, t))
      : super.lerpFrom(a, t);

  @override
  ShapeBorder? lerpTo(ShapeBorder? b, double t) => b is _FieldBorder
      ? _FieldBorder(BorderSide.lerp(borderSide, b.borderSide, t))
      : super.lerpTo(b, t);
}
