<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>A1 Smart Driving Login Code</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#ffffff;border-radius:16px;border:1px solid #e2e8f0;overflow:hidden;">
                    <tr>
                        <td style="background-color:#1B6C31;padding:24px 32px;text-align:center;">
                            <h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:800;letter-spacing:0.3px;">
                                A1 Smart Driving
                            </h1>
                            <p style="margin:6px 0 0 0;color:#dcfce7;font-size:13px;">
                                Instructor &amp; Examiner Portal Verification
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:32px;">
                            <p style="margin:0 0 16px 0;font-size:15px;line-height:1.5;">
                                Hi {{ $recipientName ?: 'there' }},
                            </p>
                            <p style="margin:0 0 24px 0;font-size:15px;line-height:1.6;color:#334155;">
                                Use the following 6-digit verification code to sign in to your A1 Smart Driving Instructor / Examiner Portal:
                            </p>
                            <div style="background-color:#f1f5f9;border:1px dashed #94a3b8;border-radius:12px;padding:20px;text-align:center;margin-bottom:24px;">
                                <span style="font-family:'Courier New',Courier,monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#0D2645;">
                                    {{ $otpCode }}
                                </span>
                            </div>
                            <p style="margin:0 0 12px 0;font-size:13px;line-height:1.5;color:#475569;">
                                This code is valid for <strong>{{ $expiresMinutes }} minutes</strong> and can only be used once.
                            </p>
                            <p style="margin:0;font-size:13px;line-height:1.5;color:#64748b;">
                                If you did not request this login code, you can safely ignore this email.
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="background-color:#f8fafc;padding:16px 32px;border-top:1px solid #e2e8f0;text-align:center;font-size:12px;color:#94a3b8;">
                            &copy; {{ date('Y') }} A1 Smart Driving. All rights reserved.
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
