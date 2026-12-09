<x-mail::message>
# {{ $heading }}

Hi {{ $name }},

{{ $messageText }}

@if (! empty($reason))
**Reason from our team:** {{ $reason }}

@endif
@if (! empty($buttonUrl) && ! empty($buttonLabel))
<x-mail::button :url="$buttonUrl">
{{ $buttonLabel }}
</x-mail::button>

@endif
If you did not expect this change, please contact our support team.

Thanks,<br>
{{ config('app.name') }}
</x-mail::message>
