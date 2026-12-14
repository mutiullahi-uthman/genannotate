import unittest

from app.tasks.import_tasks import (
    MAX_IMPORT_ERROR_LENGTH,
    VALIDATION_ERROR_OMITTED_NOTICE,
    _format_validation_errors,
)


class ImportTaskErrorFormattingTests(unittest.TestCase):
    def test_long_validation_errors_fit_job_field_and_report_omissions(self):
        errors = tuple(
            f"Row {row}: " + ("invalid value " * 20)
            for row in range(1, 50)
        )

        message = _format_validation_errors(errors)

        self.assertLessEqual(len(message), MAX_IMPORT_ERROR_LENGTH)
        self.assertTrue(message.endswith(VALIDATION_ERROR_OMITTED_NOTICE))
        self.assertLess(len(message.splitlines()), len(errors))


if __name__ == "__main__":
    unittest.main()
