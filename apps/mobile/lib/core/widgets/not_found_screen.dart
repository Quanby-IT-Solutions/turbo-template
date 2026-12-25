import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/shared/widgets/app_button.dart';
import 'package:mobile/shared/widgets/status_view.dart';

/// Where a link to a page that does not exist ends up.
class NotFoundScreen extends StatelessWidget {
  const NotFoundScreen({super.key, required this.location});

  final String location;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: StatusView(
          art: StatusArt.broken,
          title: 'Page not found',
          message: 'Nothing lives at $location.',
          action: AppButton(
            // The router's redirect decides whether that is Home or sign-in.
            onPressed: () => context.go('/'),
            child: const Text('Go Home'),
          ),
        ),
      ),
    );
  }
}
