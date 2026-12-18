import { AppModel } from './models/AppModel.js';
import { AppController } from './controllers/AppController.js';

document.addEventListener('DOMContentLoaded', () => {
  const model = new AppModel();
  const controller = new AppController(model);
  controller.init();
});
