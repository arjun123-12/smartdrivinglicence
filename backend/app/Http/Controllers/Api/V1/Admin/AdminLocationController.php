<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Location;
use Database\Seeders\LocationSeeder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminLocationController extends Controller
{
    public function index(): JsonResponse
    {
        return response()->json([
            'status' => 'success',
            'data' => $this->locations(),
        ]);
    }

    private function locations(): Collection
    {
        return Location::whereNull('admin_deleted_at')->orderByDesc('is_test_centre')
            ->orderBy('name')->get()->makeVisible('street_address');
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'postcode' => 'required|string|max:10',
            'state' => 'nullable|string|max:10',
            'city' => 'nullable|string|max:255',
            'street_address' => 'nullable|string|max:255',
            'test_centre_name' => 'nullable|string|max:255',
            'is_test_centre' => 'boolean',
            'is_active' => 'boolean',
        ]);

        $location = Location::create([
            'name' => $validated['name'],
            'postcode' => $validated['postcode'],
            'state' => $validated['state'] ?? 'SA',
            'city' => $validated['city'] ?? null,
            'street_address' => $validated['street_address'] ?? null,
            'test_centre_name' => $validated['test_centre_name'] ?? null,
            'is_test_centre' => $request->boolean('is_test_centre'),
            'is_active' => $request->has('is_active') ? $request->boolean('is_active') : true,
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Location created successfully.',
            'data' => $location->makeVisible('street_address'),
        ], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $location = Location::whereNull('admin_deleted_at')->findOrFail($id);

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'postcode' => 'required|string|max:10',
            'state' => 'nullable|string|max:10',
            'city' => 'sometimes|nullable|string|max:255',
            'test_centre_name' => 'nullable|string|max:255',
            'is_test_centre' => 'boolean',
            'is_active' => 'boolean',
        ]);

        $location->update([
            'name' => $validated['name'],
            'postcode' => $validated['postcode'],
            'state' => $validated['state'] ?? $location->state,
            'city' => array_key_exists('city', $validated) ? $validated['city'] : $location->city,
            'test_centre_name' => $validated['test_centre_name'] ?? null,
            'is_test_centre' => $request->boolean('is_test_centre'),
            'is_active' => $request->has('is_active') ? $request->boolean('is_active') : $location->is_active,
        ]);

        return response()->json([
            'status' => 'success',
            'message' => 'Location updated successfully.',
            'data' => $location,
        ]);
    }

    public function destroy(int $id): JsonResponse
    {
        DB::transaction(function () use ($id) {
            $location = Location::lockForUpdate()->findOrFail($id);
                        $location->forceFill(['admin_deleted_at' => $location->admin_deleted_at ?? now(), 'is_active' => false])->save();
        });

        return response()->json([
            'status' => 'success',
            'message' => 'Location deleted successfully.',
        ]);
    }

    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $validated = $request->validate(['is_active' => 'required|boolean']);
        $location = Location::whereNull('admin_deleted_at')->findOrFail($id);
        $location->update(['is_active' => $validated['is_active']]);

        return response()->json(['data' => $location]);
    }

    public function seedDefaultLocations(LocationSeeder $seeder): JsonResponse
    {
        [$created, $locations] = DB::transaction(fn () => [$seeder->run(), $this->locations()]);

        return response()->json([
            'status' => 'success',
            'message' => $created > 0 ? "Imported {$created} new SA locations." : 'No new SA locations to import.',
            'data' => $locations,
            'count' => $locations->count(),
            'created' => $created,
        ]);
    }
}

