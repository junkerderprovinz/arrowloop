package arrowloop.halleluja.design

/**
 * The engine's own words about a failed run, without the job's name it puts in
 * front. A refusal is told in them as well, since they say what was refused and
 * where.
 */
internal fun engineWords(reason: String, job: String): String =
    if (job.isEmpty()) reason else reason.removePrefix("$job: ")
