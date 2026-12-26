package com.gng.core

import java.io.File
import java.util.UUID

/**
 * Where the camera app puts pictures taken for a chat, until they're sent. Each has a name of its own that
 * can be remembered, because Android may close gng while the camera is open.
 */
class CapturedPhotos(private val dir: File) {
    /** An empty spot for the next picture. Also clears out ones left behind more than a day ago. */
    fun next(now: Long = System.currentTimeMillis()): File {
        dir.mkdirs()
        dir.listFiles()?.forEach { if (now - it.lastModified() > KEEP_MS) it.delete() }
        return File(dir, "${UUID.randomUUID()}.jpg")
    }

    /** The picture called [name], or null if the camera didn't leave one there. */
    fun taken(name: String): File? = File(dir, name).takeIf { it.parentFile == dir && it.isFile && it.length() > 0 }

    fun discard(name: String) {
        File(dir, name).takeIf { it.parentFile == dir }?.delete()
    }

    private companion object {
        const val KEEP_MS = 24 * 60 * 60 * 1000L
    }
}
