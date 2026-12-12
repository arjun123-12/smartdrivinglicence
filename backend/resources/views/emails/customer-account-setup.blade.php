<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>{{ !empty($details['is_reset']) ? 'Reset Your Password' : 'Welcome to A1 Smart Driving' }}</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f7f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0D2645;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border-radius:16px;border:1px solid #d7e5dc;overflow:hidden;">
                    <tr>
                        <td style="background:linear-gradient(125deg,#1B6C31 0%,#0D2645 100%);padding:26px 32px;text-align:center;">
                            <h1 style="margin:0;color:#ffffff;font-size:21px;font-weight:800;">
                                A1 Smart Driving
                            </h1>
                            <p style="margin:6px 0 0 0;color:#dcfce7;font-size:13px;">
                                {{ !empty($details['is_reset']) ? 'Account Password Reset' : 'Customer Account Created' }}
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:30px 32px;">
                            <p style="margin:0 0 14px 0;font-size:16px;font-weight:600;">
                                Hi {{ $details['first_name'] }},
                            </p>

                            @if(!empty($details['is_reset']))
                                <p style="margin:0 0 18px 0;font-size:14.5px;line-height:1.6;color:#334155;">
                                    We received a request to reset the password for your A1 Smart Driving customer account (<strong>{{ $details['email'] }}</strong>).
                                </p>
                            @else
                                <p style="margin:0 0 16px 0;font-size:14.5px;line-height:1.6;color:#334155;">
                                    Welcome to <strong>A1 Smart Driving</strong>! Your personal customer account has been created using your email address <strong>{{ $details['email'] }}</strong> so you can track lesson hours, manage package credits, download receipts, and schedule future lessons anytime.
                                </p>
                                <p style="margin:0 0 22px 0;font-size:14px;line-height:1.6;color:#334155;">
                                    For your security, we never send passwords by email. Use the secure button below to set your own password now:
                                </p>
                            @endif

                            <div style="text-align:center;margin:26px 0;">
                                <a href="{{ $details['setup_url'] }}" style="display:inline-block;padding:14px 28px;background-color:#1B6C31;color:#ffffff;text-decoration:none;font-size:14.5px;font-weight:700;border-radius:10px;">
                                    {{ !empty($details['is_reset']) ? 'Set New Password' : 'Set Up Your Password' }}
                                </a>
                            </div>

                            <p style="margin:0 0 18px 0;font-size:13px;line-height:1.5;color:#475569;">
                                This secure link expires in <strong>{{ $details['expires_hours'] ?? 24 }} hour(s)</strong> and can only be used once. After setting your password, you can sign in directly to your Customer Dashboard.
                            </p>

                            <div style="text-align:center;margin-bottom:20px;">
                                <a href="{{ $details['dashboard_url'] }}" style="color:#1B6C31;font-size:13.5px;font-weight:700;text-decoration:underline;">
                                    Go to Customer Dashboard
                                </a>
                            </div>

                            <p style="margin:18px 0 0 0;padding-top:14px;border-top:1px solid #e2e8f0;font-size:12px;line-height:1.5;color:#64748b;word-break:break-all;">
                                If the button does not open, copy and paste this link into your browser:<br>
                                {{ $details['setup_url'] }}
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="background-color:#f8fafc;padding:16px 32px;border-top:1px solid #e2e8f0;text-align:center;font-size:12px;color:#64748b;">
                            &copy; {{ date('Y') }} A1 Smart Driving. All rights reserved.
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
