const express = require('express');
const departments = require('../controllers/departments');
const admin = require('../middleware/authorize')('admin');

const recordId = require('../record-id');

const router = express.Router();

router.param('id', async (req, res, next, value) => {
    req.departmentId = await recordId('department', value);
    next();
});

router.get('/', departments.list);
router.post('/', admin, departments.create);
router.put('/:id', admin, departments.update);
router.delete('/:id', admin, departments.remove);

module.exports = router;