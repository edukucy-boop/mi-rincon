package com.shieldstream.tv.data.update

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UpdateVersionTest {
    @Test
    fun patchVersionIsNewerThanPreviousRelease() {
        assertTrue(UpdateRepositoryImpl.isNewer("1.0.11.1", "1.0.11"))
        assertTrue(UpdateRepositoryImpl.isNewer("1.0.11.1", "1.0.11-pruebas"))
        assertFalse(UpdateRepositoryImpl.isNewer("1.0.11.1", "1.0.11.1"))
        assertFalse(UpdateRepositoryImpl.isNewer("1.0.11", "1.0.11.1"))
        assertTrue(UpdateRepositoryImpl.isNewer("1.0.12", "1.0.11.1"))
    }
}
