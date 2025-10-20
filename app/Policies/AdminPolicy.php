<?php

namespace App\Policies;

use App\Models\Admin;
use App\Models\User;

class AdminPolicy
{
    /**
     * Determine whether the user can create models.
     */
    public function create(User $user): bool
    {
        return $user->isAdmin();
    }

    /**
     * Determine whether the user can view any models.
     */
    public function viewAny(User $user)
    {
        return true;
    }

    /**
     * Determine whether the user can view the model.
     */
    public function view(User $user, Admin $model): bool
    {
        return true;
    }

    /**
     * Determine whether the user can update the model.
     */
    public function update(User $user, Admin $model): bool
    {
        return $user->isSuperAdmin() || $user->is($model);
    }

    /**
     * Determine whether the user can delete the model.
     */
    public function delete(User $user, Admin $model): bool
    {
        return $user->isSuperAdmin() || $user->is($model);
    }

    /**
     * Determine whether the user can restore the model.
     */
    public function restore(User $user, Admin $model): bool
    {
        return $user->isAdmin() && $model->isSoftDeletable() && $model->deleted_at;
    }
}
