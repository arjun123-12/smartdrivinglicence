<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Booking Confirmed — A1 Smart Driving</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f7f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0D2645;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
        <tr>
            <td align="center">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border-radius:16px;border:1px solid #d7e5dc;overflow:hidden;">
                    <tr>
                        <td style="background:linear-gradient(125deg,#0D2645 0%,#1B6C31 100%);padding:28px 32px;text-align:left;">
                            <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:rgba(255,255,255,0.16);color:#dcfce7;font-size:11px;font-weight:700;letter-spacing:0.6px;text-transform:uppercase;">
                                Booking Confirmed
                            </span>
                            <h1 style="margin:10px 0 4px 0;color:#ffffff;font-size:22px;font-weight:800;">
                                A1 Smart Driving
                            </h1>
                            <p style="margin:0;color:#d2e7d7;font-size:13px;">
                                Reference: <strong style="color:#ffffff;">{{ $details['booking_reference'] }}</strong>
                            </p>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding:28px 32px;">
                            <p style="margin:0 0 14px 0;font-size:16px;font-weight:600;color:#0D2645;">
                                Hi {{ $details['customer_name'] }},
                            </p>
                            <p style="margin:0 0 22px 0;font-size:14.5px;line-height:1.6;color:#334155;">
                                Your appointment has been verified and confirmed. Here is your complete booking summary:
                            </p>

                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f8fbf9;border:1px solid #dce9e0;border-radius:12px;margin-bottom:22px;">
                                <tr>
                                    <td style="padding:14px 18px;border-bottom:1px solid #e6f0e9;font-size:13px;color:#5a6e7f;width:42%;">Booking Reference</td>
                                    <td style="padding:14px 18px;border-bottom:1px solid #e6f0e9;font-size:13.5px;font-weight:700;color:#0D2645;">{{ $details['booking_reference'] }}</td>
                                </tr>
                                <tr>
                                    <td style="padding:14px 18px;border-bottom:1px solid #e6f0e9;font-size:13px;color:#5a6e7f;">Lesson / Package</td>
                                    <td style="padding:14px 18px;border-bottom:1px solid #e6f0e9;font-size:13.5px;font-weight:700;color:#0D2645;">
                                        {{ $details['lesson_or_package_name'] }}
                                        @if(!empty($details['duration_label']))
                                            <br><span style="font-weight:500;font-size:12px;color:#1B6C31;">Scheduled session: {{ $details['duration_label'] }}</span>
                                        @endif
                                    </td>
                                </tr>
                                <tr>
                                    <td style="padding:14px 18px;border-bottom:1px solid #e6f0e9;font-size:13px;color:#5a6e7f;">Instructor / Examiner</td>
                                    <td style="padding:14px 18px;border-bottom:1px solid #e6f0e9;font-size:13.5px;font-weight:600;color:#0D2645;">{{ $details['instructor_name'] }}</td>
                                </tr>
                                <tr>
                                    <td style="padding:14px 18px;border-bottom:1px solid #e6f0e9;font-size:13px;color:#5a6e7f;">Date &amp; Time (Adelaide)</td>
                                    <td style="padding:14px 18px;border-bottom:1px solid #e6f0e9;font-size:13.5px;font-weight:700;color:#0D2645;">
                                        {{ $details['display_date'] }}<br>
                                        <span style="font-weight:600;color:#1B6C31;">{{ $details['display_time'] }} ACST/ACDT</span>
                                    </td>
                                </tr>
                                <tr>
                                    <td style="padding:14px 18px;border-bottom:1px solid #e6f0e9;font-size:13px;color:#5a6e7f;">Pickup / Meeting Address</td>
                                    <td style="padding:14px 18px;border-bottom:1px solid #e6f0e9;font-size:13.5px;font-weight:500;color:#0D2645;">{{ $details['booking_address'] }}</td>
                                </tr>
                                <tr>
                                    <td style="padding:14px 18px;font-size:13px;color:#5a6e7f;">Payment Confirmation</td>
                                    <td style="padding:14px 18px;font-size:13.5px;font-weight:700;color:#1B6C31;">
                                        {{ $details['payment_amount_display'] }} — {{ $details['payment_status_label'] }}
                                    </td>
                                </tr>
                            </table>

                            <div style="text-align:center;margin:26px 0;">
                                <a href="{{ $details['dashboard_url'] }}" style="display:inline-block;padding:13px 26px;background-color:#1B6C31;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;border-radius:10px;">
                                    Open My Customer Dashboard
                                </a>
                            </div>

                            <div style="background-color:#f8fafc;border-left:3px solid #1B6C31;padding:12px 16px;border-radius:6px;margin-top:18px;">
                                <p style="margin:0 0 4px 0;font-size:13px;font-weight:700;color:#0D2645;">Cancellation &amp; Rescheduling Policy</p>
                                <p style="margin:0;font-size:12.5px;line-height:1.55;color:#475569;">
                                    Please provide at least <strong>{{ $details['cancellation_hours'] ?? 24 }} hours notice</strong> before your scheduled start time to cancel or reschedule without penalty. You can manage upcoming lessons anytime from your Customer Dashboard.
                                </p>
                            </div>
                        </td>
                    </tr>
                    <tr>
                        <td style="background-color:#f8fafc;padding:16px 32px;border-top:1px solid #e2e8f0;text-align:center;font-size:12px;color:#64748b;">
                            Need assistance? Contact A1 Smart Driving Support &bull; &copy; {{ date('Y') }} A1 Smart Driving
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
