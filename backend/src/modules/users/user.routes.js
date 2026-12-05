import express from 'express';
import * as userController from './user.controller.js';
import { authGuard, roleGuard } from "../../middleware/role.guard.js";


const router = express.Router();





router
  .route('/')
  // Allow admin and super admin to create and list users
  .post(authGuard, roleGuard(["SUPER_ADMIN", "DIVISION_ADMIN", "ADMIN"]), userController.createUser)
  .get(authGuard, roleGuard(["SUPER_ADMIN", "DIVISION_ADMIN", "ADMIN"]), userController.getAllUsers);

router
  .route('/:id')
  .get(authGuard, roleGuard(["SUPER_ADMIN", "DIVISION_ADMIN", "ADMIN"]), userController.getUserById)
  // Allow admin and super admin to update users and scoped roles
  .put(authGuard, roleGuard(["SUPER_ADMIN", "DIVISION_ADMIN", "ADMIN"]), userController.updateUser);


  export default router;


// We will add authentication and authorization middleware here later
// to ensure only Admins can create or update users.

// router
//   .route('/')
//   .post(userController.createUser)    // POST /api/users
//   .get(userController.getAllUsers);   // GET /api/users

// router
//   .route('/:id')
//   .get(userController.getUserById)    // GET /api/users/:id
//   .put(userController.updateUser)// PUT /api/users/:id

