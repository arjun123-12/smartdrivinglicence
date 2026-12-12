<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>New Booking Assigned — A1 Smart Driving</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f7f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0D2645;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;border:1px solid #d7e5dc;overflow:hidden;">
                    <tr>
                        <td style="background-color:#0D2645;padding:26px 32px;">
                            <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:#1B6C31;color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;">
                                New Booking Assigned
                            </span>
                            <h1 style="margin:10px 0 4px 0;color:#ffffff;font-size:21px;font-weight:800;">
                                {{ $details['lesson_type'] }}
                            </h1>
                            <p style="margin:0;color:#cbd5e1;font-size:13px;">
                                Reference: <strong style="color:#ffffff;">{{ $details['booking_reference'] }}</strong>
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:28px 32px;">
                            <p style="margin:0 0 14px 0;font-size:15.5px;font-weight:600;">
                                Hi {{ $details['instructor_name'] }},
                            </p>
                            <p style="margin:0 0 20px 0;font-size:14.5px;line-height:1.6;color:#334155;">
                                A new confirmed booking has been scheduled with you and synced to your schedule.
                            </p>

                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fbf9;border:1px solid #dce9e0;border-radius:12px;margin-bottom:22px;">
                                <tr>
                                    <td style="padding:13px 18px;border-bottom:1px solid #e6f0e9;font-size:13px;color:#5a6e7f;width:40%;">Booking Reference</td>
                                    <td style="padding:13px 18px;border-bottom:1px solid #e6f0e9;font-size:13.5px;font-weight:700;">{{ $details['booking_reference'] }}</td>
                                </tr>
                                <tr>
                                    <td style="padding:13px 18px;border-bottom:1px solid #e6f0e9;font-size:13px;color:#5a6e7f;">Customer</td>
                                    <td style="padding:13px 18px;border-bottom:1px solid #e6f0e9;font-size:13.5px;font-weight:700;">{{ $details['customer_name'] }}</td>
                                </tr>
                                <tr>
                                    <td style="padding:13px 18px;border-bottom:1px solid #e6f0e9;font-size:13px;color:#5a6e7f;">Contact Details</td>
                                    <td style="padding:13px 18px;border-bottom:1px solid #e6f0e9;font-size:13.5px;color:#0D2645;">
                                        Phone: <strong>{{ $details['customer_phone'] ?: 'Not provided' }}</strong><br>
                                        Email: {{ $details['customer_email'] }}
                                    </td>
                                </tr>
                                <tr>
                                    <td style="padding:13px 18px;border-bottom:1px solid #e6f0e9;font-size:13px;color:#5a6e7f;">Lesson / Test Type</td>
                                    <td style="padding:13px 18px;border-bottom:1px solid #e6f0e9;font-size:13.5px;font-weight:600;">{{ $details['lesson_type'] }}</td>
                                </tr>
                                <tr>
                                    <td style="padding:13px 18px;border-bottom:1px solid #e6f0e9;font-size:13px;color:#5a6e7f;">Duration</td>
                                    <td style="padding:13px 18px;border-bottom:1px solid #e6f0e9;font-size:13.5px;font-weight:700;color:#1B6C31;">{{ $details['duration_label'] }}</td>
                                </tr>
                                <tr>
                                    <td style="padding:13px 18px;border-bottom:1px solid #e6f0e9;font-size:13px;color:#5a6e7f;">Date &amp; Time (Adelaide)</td>
                                    <td style="padding:13px 18px;border-bottom:1px solid #e6f0e9;font-size:13.5px;font-weight:700;">{{ $details['display_date'] }} &bull; {{ $details['display_time'] }}</td>
                                </tr>
                                <tr>
                                    <td style="padding:13px 18px;font-size:13px;color:#5a6e7f;">Pickup / Location Address</td>
                                    <td style="padding:13px 18px;font-size:13.5px;">{{ $details['booking_address'] }}</td>
                                </tr>
                            </table>

                            <div style="text-align:center;margin:24px 0 8px 0;">
                                <a href="{{ $details['instructor_dashboard_url'] }}" style="display:inline-block;padding:13px 26px;background-color:#0D2645;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;border-radius:10px;">
                                    View Instructor Schedule Dashboard
                                </a>
                            </div>
                        </td>
                    </tr>
                    <tr>
                        <td style="background-color:#f8fafc;padding:16px 32px;border-top:1px solid #e2e8f0;text-align:center;font-size:12px;color:#64748b;">
                            A1 Smart Driving Instructor Notification &bull; &copy; {{ date('Y') }}
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
