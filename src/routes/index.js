import { Router } from 'express';
import healthRoute from './health.route.js';
import userRoute from './user.route.js';
import authRoute from './auth.route.js';
import shelterRoute from './shelter.route.js';
import catRoute from './cat.route.js';
import adoptionRoute from './adoption.route.js';
import menuRoute from './menu.route.js';
import promoRoute from './promo.route.js';
import articleRoute from './article.route.js';
import siteSettingRoute from './siteSetting.route.js';
import reservationRoute from './reservation.route.js';
import feedbackRoute from './feedback.route.js';
import ragRoute from './rag.route.js';
import securityRoute from './security.route.js';
import dashboardRoute from './dashboard.route.js';
import faqRoute from './faq.route.js';
import whatsappRoute from './whatsapp.route.js';

const router = Router();

// Mount routes
router.use('/health', healthRoute);
router.use('/auth', authRoute);
router.use('/users', userRoute);
router.use('/shelters', shelterRoute);
router.use('/cats', catRoute);
router.use('/adoptions', adoptionRoute);
router.use('/menus', menuRoute);
router.use('/promos', promoRoute);
router.use('/articles', articleRoute);
router.use('/site-settings', siteSettingRoute);
router.use('/reservations', reservationRoute);
router.use('/feedbacks', feedbackRoute);
router.use('/rag', ragRoute);
router.use('/security', securityRoute);
router.use('/dashboard', dashboardRoute);
router.use('/faqs', faqRoute);
router.use('/whatsapp', whatsappRoute);

export default router;
