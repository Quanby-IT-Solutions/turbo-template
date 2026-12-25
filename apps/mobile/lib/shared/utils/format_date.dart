import 'package:flutter/material.dart';

/// A date as this device's locale writes it, or a dash when there is none.
String formatDate(BuildContext context, DateTime? date) => date == null
    ? '—'
    : MaterialLocalizations.of(context).formatShortDate(date.toLocal());
