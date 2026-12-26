package com.gng.core

import java.io.File
import java.nio.file.Files
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class CapturedPhotosTest {
    private val root: File = Files.createTempDirectory("gng-photos").toFile()
    private val dir = File(root, "camera")
    private val photos = CapturedPhotos(dir)

    @AfterTest fun cleanUp() { root.deleteRecursively() }

    @Test fun `each picture gets a place of its own`() {
        val a = photos.next()
        val b = photos.next()
        assertNotEquals(a, b)
        assertTrue(dir.isDirectory, "the camera app can't make the folder itself")
        assertFalse(a.exists())
    }

    @Test fun `a picture is found by its name, also after gng was closed`() {
        val file = photos.next().apply { writeText("jpeg") }
        assertEquals(file, CapturedPhotos(dir).taken(file.name))
    }

    @Test fun `no picture when the camera left nothing`() {
        val file = photos.next()
        assertNull(photos.taken(file.name))
        file.createNewFile()
        assertNull(photos.taken(file.name))
    }

    @Test fun `discarding removes it`() {
        val file = photos.next().apply { writeText("jpeg") }
        photos.discard(file.name)
        assertFalse(file.exists())
        photos.discard(file.name)
    }

    @Test fun `only pictures in its own folder`() {
        val other = File(root, "secret.jpg").apply { writeText("x") }
        photos.next()
        assertNull(photos.taken("../secret.jpg"))
        photos.discard("../secret.jpg")
        assertTrue(other.exists())
    }

    @Test fun `forgotten pictures go after a day, recent ones stay`() {
        val now = System.currentTimeMillis()
        val old = photos.next().apply { writeText("old"); setLastModified(now - 25 * 3_600_000L) }
        val recent = photos.next().apply { writeText("new"); setLastModified(now - 3_600_000L) }
        photos.next(now)
        assertFalse(old.exists())
        assertTrue(recent.exists())
    }
}
