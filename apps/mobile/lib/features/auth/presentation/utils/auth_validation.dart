/// Client-side auth field rules.
///
/// Login and registration share an inline check so short passwords fail
/// before a network request. The server remains the authority.
class AuthValidation {
  AuthValidation._();

  static const int passwordMinLength = 8;

  /// Inline error for a password field, or null when acceptable.
  static String? password(String? value) {
    if (value == null || value.isEmpty) return 'Please enter your password';
    if (value.length < passwordMinLength) {
      return 'Password must be at least $passwordMinLength characters';
    }
    return null;
  }
}
