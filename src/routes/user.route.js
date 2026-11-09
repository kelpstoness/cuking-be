import { Router } from 'express';
import { UserController } from '../controllers/user.controller.js';
import { validate } from '../middlewares/validate.middleware.js';
import { createUserSchema, updateUserSchema, userIdParamSchema } from '../validations/user.validation.js';

const router = Router();

router.get('/', UserController.getAll);
router.get('/:id', validate(userIdParamSchema, 'params'), UserController.getById);
router.post('/', validate(createUserSchema, 'body'), UserController.create);
router.put(
  '/:id',
  validate(userIdParamSchema, 'params'),
  validate(updateUserSchema, 'body'),
  UserController.update
);
router.delete('/:id', validate(userIdParamSchema, 'params'), UserController.delete);

export default router;
