package arrowloop.halleluja.design

import java.time.OffsetDateTime

/**
 * The engine's own words about a failed run, without the job's name it puts in
 * front. A refusal is told in them as well, since they say what was refused and
 * where.
 */
internal fun engineWords(reason: String, job: String): String =
    if (job.isEmpty()) reason else reason.removePrefix("$job: ")

/** The moment a job last synced, from the RFC 3339 time the engine sends, in milliseconds. */
internal fun lastSync(time: String): Long = OffsetDateTime.parse(time).toInstant().toEpochMilli()
