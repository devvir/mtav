<?php

namespace App\Services\Lottery\Solvers\Glpk\lib;

use App\Services\Lottery\Solvers\Glpk\Exceptions\GlpkException;
use Throwable;

/**
 * Handles file operations for GLPK solver.
 *
 * Manages creation, writing, and cleanup of temporary files
 * used during GLPK optimization process: each solve's in a directory of its own, that only
 * this process may enter, so no one else can place or read a file where GLPK looks.
 */
class Files
{
    /** @var array<string, string> Maps filenames to their contents for audit trail */
    protected array $artifacts = [];

    /** The current solve's own directory, made at its first file */
    private ?string $dir = null;

    public function __construct(protected string $tempDir)
    {
    }

    /**
     * Write content to temporary file.
     *
     * Creates a temporary file with the specified prefix and suffix (extension),
     * writes the provided content, and returns the file path.
     *
     * @param  string  $prefix  Filename prefix (e.g., 'phase1_', 'data_')
     * @param  string  $suffix  Filename suffix/extension (e.g., '.mod', '.dat')
     * @param  string  $content  Content to write to file
     *
     * @return string Path to created file
     *
     * @throws GlpkException if file cannot be created or written
     */
    public function write(string $prefix, string $suffix, string $content): string
    {
        try {
            $file = $this->path($prefix, $suffix);

            $result = file_put_contents($file, $content);

            if ($result === false) {
                throw (new GlpkException(
                    "Failed to write content to file {$file}"
                ))->with([
                    'file'         => $file,
                    'temp_dir'     => $this->tempDir,
                    'content_size' => strlen($content),
                ]);
            }

            // Store content for audit trail
            $this->artifacts[basename($file)] = $content;

            return $file;
        } catch (GlpkException $e) {
            throw $e;
        } catch (Throwable $e) {
            throw (new GlpkException(
                "Error creating temporary file: {$e->getMessage()}",
                0,
                $e
            ))->with([
                'temp_dir'       => $this->tempDir,
                'prefix'         => $prefix,
                'suffix'         => $suffix,
                'original_error' => $e->getMessage(),
            ]);
        }
    }

    /**
     * Reserve a unique path for GLPK solution (.sol) output.
     *
     * @return string Path to store the solution file in
     *
     * @throws GlpkException if temporary path cannot be reserved
     */
    public function reserveSolutionPath(): string
    {
        return $this->path('mtav_sol_', '.sol');
    }

    /**
     * Ensure file exists, has content, and is ready for reading.
     *
     * Validates the file and ensures all buffers are flushed to prevent
     * race conditions where the process has exited but file I/O is incomplete.
     *
     * @param  string  $filepath  Path to file to validate
     *
     * @throws GlpkException if file doesn't exist or is empty
     */
    public function ensureReadable(string $filepath): void
    {
        if (! file_exists($filepath) || filesize($filepath) === 0) {
            throw (new GlpkException(
                'GLPK did not generate a solution file.'
            ))->with([
                'filepath'    => $filepath,
                'file_exists' => file_exists($filepath),
                'file_size'   => file_exists($filepath) ? filesize($filepath) : null,
                'artifacts'   => array_keys($this->artifacts),
            ]);
        }

        // Ensure all kernel buffers are flushed to disk
        $handle = fopen($filepath, 'r');

        if ($handle !== false) {
            fsync($handle);
            fclose($handle);
        }

        clearstatcache(true, $filepath);

        // Store solution file content for audit trail
        if (file_exists($filepath)) {
            $this->artifacts[basename($filepath)] = file_get_contents($filepath);
        }
    }

    /**
     * Get all artifacts (file contents) captured during execution.
     *
     * @return array<string, string> Map of filename => content
     */
    public function getArtifacts(): array
    {
        return $this->artifacts;
    }

    /**
     * Deletes the specified temporary files. Failures are silently ignored
     * since cleanup is best-effort and shouldn't fail the main operation.
     *
     * @param  array<string|null>  $files  Array of file paths to delete
     */
    public function cleanup(array $files): void
    {
        foreach (array_filter($files) as $file) {
            if (file_exists($file)) {
                @unlink($file);
            }
        }

        // Emptied, the solve's directory goes too: the next solve makes its own
        if ($this->dir !== null && @rmdir($this->dir)) {
            $this->dir = null;
        }
    }

    /**
     * A new file's path in the solve's own directory: its name unique among the artifacts
     *
     * @throws GlpkException if the directory cannot be made
     */
    private function path(string $prefix, string $suffix): string
    {
        if ($this->dir === null) {
            $dir = rtrim($this->tempDir, '/') . '/mtav-glpk-' . bin2hex(random_bytes(8));

            if (! @mkdir($dir, 0700)) {
                throw (new GlpkException(
                    "Failed to create a temporary directory in {$this->tempDir}"
                ))->with([
                    'temp_dir' => $this->tempDir,
                    'prefix'   => $prefix,
                    'suffix'   => $suffix,
                ]);
            }

            $this->dir = $dir;
        }

        return $this->dir . '/' . $prefix . bin2hex(random_bytes(4)) . $suffix;
    }
}
