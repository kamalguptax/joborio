<x-mail::message>
# Your account is verified

Hi {{ $name }},

Good news — your {{ $kind }} account has been verified. Your dashboard is now fully unlocked and you can start working right away.

<x-mail::button :url="$dashboardUrl">
Open my dashboard
</x-mail::button>

Thanks,<br>
{{ config('app.name') }}
</x-mail::message>
