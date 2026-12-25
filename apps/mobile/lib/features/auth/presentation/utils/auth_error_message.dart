import 'package:dio/dio.dart';

/// Maps an auth failure to a fixed, user-facing string.
///
/// Errors used to be rendered with `error.toString()`, and the Dio branch fell
/// back to `error.message`, which embeds the host and port it tried to reach.
/// That put internal infrastructure on a user's screen — and into any
/// screenshot they send to support.
///
/// Every branch below returns a fixed string. Nothing derived from the
/// exception is interpolated, so there is no path by which a URL, a stack
/// frame or a server's raw text can reach the UI.
String authErrorMessage(Object? error) {
  if (error is DioException) {
    switch (error.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.receiveTimeout:
        return 'The server took too long to respond. Please try again.';
      case DioExceptionType.connectionError:
        return 'Could not reach the server. Check your connection and try again.';
      case DioExceptionType.badCertificate:
        return 'Could not establish a secure connection.';
      case DioExceptionType.cancel:
        return 'The request was cancelled.';
      case DioExceptionType.badResponse:
      case DioExceptionType.unknown:
        return _fromCode(error.response?.data) ??
            _fromStatus(error.response?.statusCode);
    }
  }

  return 'Something went wrong. Please try again.';
}

/// Text for the few refusals whose code says more than their status.
///
/// Only the code is read, and only compared, so the server's own words still
/// never reach the screen. Neither case tells a stranger who has an account:
/// the server checks the password before it asks for a verified email, and it
/// reveals a taken address only when it is configured to.
String? _fromCode(Object? body) {
  final code = body is Map<String, dynamic> ? body['code'] : null;
  return switch (code) {
    'EMAIL_NOT_VERIFIED' =>
      'Verify your email first. Open the link we sent you, then sign in.',
    'USER_ALREADY_EXISTS' || 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' =>
      'That email is already registered.',
    // The server does not list this app's address among its trusted origins: a
    // deployment fault, and nothing about the credentials.
    'INVALID_ORIGIN' =>
      "This app isn't allowed to connect to the server. Please contact support.",
    _ => null,
  };
}

/// Status-based text. Deliberately coarse: the distinctions a user can act on
/// are "your credentials", "slow down", and "not your fault".
String _fromStatus(int? status) {
  if (status == null) return 'Something went wrong. Please try again.';

  if (status == 401 || status == 403) {
    // Same string for both, and for a missing account: a distinct message per
    // case is an account-enumeration oracle, exactly as in the reset flow.
    return 'Incorrect email or password.';
  }
  if (status == 409) return 'That email is already registered.';
  if (status == 422 || status == 400) {
    return 'Please check the details you entered.';
  }
  if (status == 429) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (status >= 500) {
    return 'The server is having trouble. Please try again shortly.';
  }

  return 'Something went wrong. Please try again.';
}
