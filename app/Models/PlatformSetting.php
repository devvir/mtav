<?php

namespace App\Models;

use App\Models\Concerns\RecordsActivity;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * What superadmins set for the whole platform, by name (each with its default here)
 */
class PlatformSetting extends Model
{
    use RecordsActivity;

    /** The least a lottery run takes, as people see it, in seconds (the solving is quicker) */
    public const LOTTERY_SECONDS = 'lottery_seconds';

    /**
     * Hours after a run completes before every family's ranking, and the whole record, are
     * everyone's in the project: time for admins to invalidate a run nobody could game
     */
    public const DISCLOSURE_HOURS = 'disclosure_hours';

    public const DEFAULTS = [
        self::LOTTERY_SECONDS  => 8,
        self::DISCLOSURE_HOURS => 48,
    ];

    public $incrementing = false;

    protected $primaryKey = 'key';

    protected $keyType = 'string';

    protected $fillable = ['key', 'value'];

    protected $casts = ['value' => 'json'];

    /** Kept in the cache (and once a request), forgotten as it changes */
    public static function value(string $key): mixed
    {
        $stored = Cache::memo()->rememberForever(self::cacheKey($key), fn () => ['value' => static::find($key)?->value]);

        return $stored['value'] ?? self::DEFAULTS[$key] ?? null;
    }

    public static function put(string $key, mixed $value): void
    {
        static::updateOrCreate(['key' => $key], ['value' => $value]);
    }

    /** A change is read anew once it is in the database (a request reading meanwhile keeps nothing old) */
    protected static function booted(): void
    {
        $forget = fn (self $setting) => DB::afterCommit(fn () => Cache::memo()->forget(self::cacheKey($setting->key)));

        static::saved($forget);
        static::deleted($forget);
    }

    private static function cacheKey(string $key): string
    {
        return "platform-setting:{$key}";
    }
}
