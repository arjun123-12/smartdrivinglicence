<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Setting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

class PassedWallController extends Controller
{
    public const KEY = 'homepage_passed_wall';

    public function show(): JsonResponse
    {
        $section = $this->content();
        if ($section !== null) {
            $section['learners'] = $section['enabled']
                ? array_values(array_filter($section['learners'], fn ($learner) => $learner['active']))
                : [];
        }

        return response()->json(['data' => $section]);
    }

    public function edit(): JsonResponse
    {
        return response()->json(['data' => $this->content()]);
    }

    private function content(): ?array
    {
        $value = Setting::get(self::KEY);

        return $value === null ? null : json_decode($value, true);
    }

    public function update(Request $request): JsonResponse
    {
        $request->validate([
            'content' => 'required|json|max:60000',
            'photos' => 'sometimes|array|max:20',
            'photos.*' => 'required|image|mimes:jpg,jpeg,png,webp|max:5120',
        ]);

        $content = Validator::make(
            ['section' => json_decode($request->input('content'), true)],
            [
                'section' => 'required|array:enabled,eyebrow,title,highlightWord,subtitle,learners',
                'section.enabled' => 'required|boolean',
                'section.eyebrow' => 'present|nullable|string|max:100',
                'section.title' => 'required|string|max:150',
                'section.highlightWord' => 'present|nullable|string|max:100',
                'section.subtitle' => 'present|nullable|string|max:500',
                'section.learners' => 'present|array|list|max:20',
                'section.learners.*' => 'required|array:id,name,suburb,feedback,image,badge,active',
                'section.learners.*.id' => 'required|string|max:64|distinct',
                'section.learners.*.name' => 'required|string|max:100',
                'section.learners.*.suburb' => 'present|nullable|string|max:100',
                'section.learners.*.feedback' => 'present|nullable|string|max:500',
                'section.learners.*.image' => ['present', 'nullable', 'string', 'max:1000', function ($attribute, $value, $fail) {
                    if (!preg_match('~^/storage/passed-wall/[A-Za-z0-9]+\.(jpe?g|png|webp)$~D', $value)
                        && !(preg_match('~^https?://~i', $value) && filter_var($value, FILTER_VALIDATE_URL))) {
                        $fail('Enter a valid HTTP or HTTPS photo URL.');
                    }
                }],
                'section.learners.*.badge' => 'present|nullable|string|max:50',
                'section.learners.*.active' => 'required|boolean',
            ]
        )->validate()['section'];

        $photos = $request->file('photos', []);
        foreach ($content['learners'] as $index => $learner) {
            if (empty($learner['image']) && !isset($photos[$index])) {
                throw ValidationException::withMessages(["photos.$index" => 'Choose a photo or enter an image URL.']);
            }
        }

        $paths = [];
        try {
            foreach ($content['learners'] as $index => &$learner) {
                if (!isset($photos[$index])) {
                    continue;
                }

                $path = $photos[$index]->store('passed-wall', 'public');
                abort_unless($path, 500, 'The learner photo could not be saved.');
                $paths[] = $path;
                $learner['image'] = '/storage/'.$path;
            }
            unset($learner);

            Setting::set(self::KEY, json_encode($content, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), 'homepage');
        } catch (\Throwable $exception) {
            Storage::disk('public')->delete($paths);
            throw $exception;
        }

        return response()->json(['data' => $content]);
    }
}
