<?php

return [
    'mfa' => [
        'password_string' => 'The password must be text.',
        'password_max' => 'The password must be at most :max characters.',
        'code_required' => 'Enter an application code or a recovery code.',
        'one_factor' => 'Use only one type of code at a time.',
        'authenticator_required' => 'Confirm activation with an application code.',
        'verify_email' => 'Check your e-mail address before activating the MFA.',
        'enrollment_expired' => 'Activation has expired. Repeat with your password.',
        'enrollment_required' => 'Activate the MFA to access the functions of this account.',
        'challenge_required' => 'Enter an MFA code to continue.',
        'invalid_code' => 'The code is invalid, expired or already used.',
        'cannot_disable' => 'The MFA is mandatory for privileged accounts.',
        'notifications' => [
            'enrollment_started' => 'Add this account to your authentication application.',
            'enabled' => 'The MFA is activated. Keep your recovery codes in a safe place.',
            'verified' => 'Successful MFA verification.',
            'recovery_regenerated' => 'The old recovery codes and other sessions have been revoked.',
            'disabled' => 'The MFA has been deactivated. The remaining sessions were revoked.',
        ],
    ],
    'login' => [
        'email' => [
            'required' => 'The email address is required.',
            'invalid' => 'Enter a valid email address.',
        ],
        'password' => [
            'required' => 'The password is required.',
        ],
    ],
    'notifications' => [
        'logout_succeeded' => 'You have signed out.',
        'password_link_requested' => 'If an account corresponds to this address, a reset link has been sent.',
        'password_reset_succeeded' => 'The password has been reset. The old sessions were dismissed.',
        'verification_sent' => 'If necessary, a new verification link has been sent.',
        'email_verified' => 'The e-mail address has been checked.',
        'sessions_revoked' => 'The remaining sessions were revoked.',
    ],
    'password_reset' => [
        'token' => [
            'required' => 'The reset token is mandatory.',
            'invalid' => 'The reset link is invalid or expired.',
        ],
        'password' => [
            'required' => 'The new password is mandatory.',
            'confirmed' => 'The confirmation of the password does not correspond.',
        ],
    ],
    'sessions' => [
        'password_invalid' => 'The current password is incorrect.',
    ],
    'errors' => [
        'security_audit_immutable' => 'The safety log cannot be changed.',
    ],
    'mail' => [
        'password_reset' => [
            'subject' => 'Reset your password',
            'introduction' => 'A reset request has been received for your account.',
            'action' => 'Choose a new password',
            'expiration' => 'This link expires in :minutes minutes.',
            'ignore' => 'If you are not the source of this request, no action is required.',
        ],
        'verification' => [
            'subject' => 'Checking your e-mail address',
            'introduction' => 'Check your e-mail address to secure your account.',
            'action' => 'Check my e-mail address',
            'ignore' => 'If you have not created this account, no action is required.',
        ],
    ],
];
