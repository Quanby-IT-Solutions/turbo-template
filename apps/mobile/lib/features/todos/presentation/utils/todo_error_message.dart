import 'package:dio/dio.dart';

/// Maps a failed todo request to a fixed string the person can act on.
///
/// Nothing from the exception is shown: its text carries the host it tried to
/// reach. Same reasoning as `authErrorMessage`.
String todoErrorMessage(Object? error) {
  if (error is DioException) {
    switch (error.type) {
      case DioExceptionType.connectionError:
        return 'You appear to be offline. Check your connection and try again.';
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.receiveTimeout:
        return 'The server took too long to respond. Please try again.';
      case DioExceptionType.badCertificate:
      case DioExceptionType.cancel:
      case DioExceptionType.badResponse:
      case DioExceptionType.unknown:
        return switch (error.response?.statusCode) {
          401 => 'Your session has ended. Sign out, then sign in again.',
          403 => "Your account doesn't have permission to do this.",
          429 => 'Too many requests. Please wait a moment and try again.',
          _ => 'Something went wrong on our side. Please try again.',
        };
    }
  }
  return 'Something went wrong. Please try again.';
}
