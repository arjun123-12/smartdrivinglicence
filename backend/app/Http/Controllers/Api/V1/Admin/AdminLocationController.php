<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Location;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AdminLocationController extends Controller
{
    public function index(): JsonResponse
    {
        $locations = Location::whereNull('admin_deleted_at')->orderBy('is_test_centre', 'desc')
            ->orderBy('name', 'asc')
            ->get();

        return response()->json([
            'status' => 'success',
            'data' => $locations->makeVisible('street_address'),
        ]);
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
            'test_centre_name' => 'nullable|string|max:255',
            'is_test_centre' => 'boolean',
            'is_active' => 'boolean',
        ]);

        $location->update([
            'name' => $validated['name'],
            'postcode' => $validated['postcode'],
            'state' => $validated['state'] ?? $location->state,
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

    public function seedDefaultLocations(): JsonResponse
    {
        (new \Database\Seeders\LocationSeeder())->run();

        $locations = Location::whereNull('admin_deleted_at')->orderBy('is_test_centre', 'desc')
            ->orderBy('name', 'asc')
            ->get();

        return response()->json([
            'status' => 'success',
            'message' => 'Successfully seeded South Australia locations and DIT test centres (' . $locations->count() . ' total).',
            'data' => $locations,
            'count' => $locations->count(),
        ]);
    }
}

