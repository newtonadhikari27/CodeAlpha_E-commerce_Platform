"""Seed the store with realistic demo data.

Usage:
    python manage.py seed_data           # create demo data if missing
    python manage.py seed_data --reset   # wipe catalog/orders/demo users, reseed

What you get:
* 6 categories, 24 products (with generated placeholder images)
* admin account:  admin@novamart.dev  / Admin@1234
* demo customer:  jane@example.com    / User@1234
* 2 sample orders for the demo customer
"""
import random
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from accounts.models import User
from orders.models import Order, OrderItem
from products.models import Category, Product

# name, description, price, stock, rating, featured, image label
CATEGORIES = [
    ('Electronics', 'Smart gadgets and audio gear for everyday life.', ('#4F46E5', '#7C3AED')),
    ('Fashion', 'Wardrobe staples and accessories that last.', ('#EC4899', '#F97316')),
    ('Home & Living', 'Cozy, practical pieces for every room.', ('#F59E0B', '#EF4444')),
    ('Beauty & Care', 'Feel-good skincare and daily essentials.', ('#8B5CF6', '#EC4899')),
    ('Sports & Outdoors', 'Gear for training, riding and camping.', ('#14B8A6', '#0EA5E9')),
    ('Books & Stationery', 'Analog tools for focus and creativity.', ('#0EA5E9', '#6366F1')),
]

# (category, name, image label, price, stock, rating, featured, description)
PRODUCTS = [
    ('Electronics', 'Wireless Noise-Canceling Headphones', 'Headphones',
     '199.99', 25, 4.7, True,
     'Over-ear Bluetooth 5.3 headphones with active noise cancellation, 40-hour battery life and a comfy memory-foam headband.'),
    ('Electronics', 'Smart Fitness Watch Pro', 'Smart Watch',
     '129.50', 40, 4.5, True,
     'Tracks heart rate, sleep and 20+ sport modes. 1.8" AMOLED display, 7-day battery and 5ATM water resistance.'),
    ('Electronics', 'Portable Bluetooth Speaker', 'Speaker',
     '59.99', 60, 4.3, False,
     'Punchy 360° sound in a pocket-size body. IPX7 waterproof, 12-hour playtime and stereo pairing support.'),
    ('Electronics', '4K Action Camera', 'Camera',
     '249.00', 15, 4.6, True,
     'Ultra HD 60fps recording, electronic image stabilization and a rugged waterproof case down to 40 meters.'),
    ('Fashion', 'Classic Denim Jacket', 'Denim Jacket',
     '89.99', 30, 4.4, False,
     'Timeless mid-wash denim jacket with brushed cotton lining. Works with everything, ages beautifully.'),
    ('Fashion', 'Everyday Cotton T-Shirt', 'T-Shirt',
     '24.99', 100, 4.2, False,
     'Soft 100% organic cotton tee with a relaxed fit and reinforced neckline. Pre-shrunk and tag-free.'),
    ('Fashion', 'Leather Weekend Bag', 'Weekend Bag',
     '149.00', 12, 4.8, True,
     'Full-grain leather duffel with a 45L cabin-friendly capacity, brass hardware and detachable shoulder strap.'),
    ('Fashion', 'Running Sneakers Ultra', 'Sneakers',
     '119.99', 35, 4.6, True,
     'Lightweight knit upper with responsive foam midsole — built for daily runs and long city walks.'),
    ('Home & Living', 'Aroma Diffuser & Lamp', 'Diffuser',
     '49.99', 45, 4.5, False,
     'Ultrasonic diffuser with 7-color ambient light, 300ml tank and auto shut-off. Quiet enough for the bedroom.'),
    ('Home & Living', 'Memory Foam Pillow (2-Pack)', 'Pillows',
     '39.99', 80, 4.3, False,
     'Contoured cooling-gel memory foam pillows that keep spine alignment in every sleep position.'),
    ('Home & Living', 'Stainless Steel Bottle 1L', 'Bottle',
     '19.99', 120, 4.7, True,
     'Double-wall vacuum insulation keeps drinks cold for 24h or hot for 12h. Leak-proof, BPA-free.'),
    ('Home & Living', 'Minimalist Wall Clock', 'Wall Clock',
     '34.99', 25, 4.1, False,
     'Silent sweep movement in a slim 12" wooden frame — no ticking, all style.'),
    ('Beauty & Care', 'Vitamin C Face Serum', 'Face Serum',
     '29.99', 50, 4.6, True,
     '20% vitamin C with hyaluronic acid and vitamin E. Brightens skin tone in 4 weeks, dermatologist tested.'),
    ('Beauty & Care', 'Herbal Shampoo & Conditioner Set', 'Hair Care',
     '22.50', 65, 4.4, False,
     'Sulfate-free rosemary and argan-oil duo for stronger, shinier hair. Safe for colored hair.'),
    ('Beauty & Care', 'Electric Toothbrush Slim', 'Toothbrush',
     '45.00', 30, 4.5, False,
     'Sonic cleaning with 5 modes, 2-minute smart timer and 30-day battery. Comes with 3 brush heads.'),
    ('Beauty & Care', 'Lavender Candle Set', 'Candles',
     '27.99', 40, 4.8, True,
     'Three hand-poured soy candles with essential-oil lavender, bergamot and cedar. 25-hour burn each.'),
    ('Sports & Outdoors', 'Yoga Mat Premium 6mm', 'Yoga Mat',
     '35.99', 55, 4.7, False,
     'Non-slip TPE mat with alignment lines and carry strap. Cushions knees and wrists comfortably.'),
    ('Sports & Outdoors', 'Adjustable Dumbbell Set 20kg', 'Dumbbells',
     '159.00', 10, 4.5, False,
     'Space-saving dial dumbbells from 2.5–20kg each with anti-roll handles and a compact tray.'),
    ('Sports & Outdoors', 'Cycling Helmet Aero', 'Helmet',
     '79.99', 20, 4.4, False,
     'In-mold polycarbonate helmet with 18 vents, dial-fit system and rear LED light. CPSC certified.'),
    ('Sports & Outdoors', 'Camping Tent 2-Person', 'Tent',
     '139.00', 8, 4.6, True,
     'Weatherproof 2-person dome tent, sets up in 60 seconds. Taped seams and 3000mm waterproof coating.'),
    ('Books & Stationery', 'Leather-Bound Journal', 'Journal',
     '18.99', 90, 4.8, True,
     '240 pages of thick dotted paper in a hand-stitched faux-leather cover with an elastic closure.'),
    ('Books & Stationery', 'Desk Organizer Set', 'Organizer',
     '29.99', 35, 4.2, False,
     'Bamboo desktop set with pen cup, phone stand and three stacking drawers. Keeps the desk zen.'),
    ('Books & Stationery', 'Premium Fountain Pen Set', 'Fountain Pen',
     '42.00', 22, 4.5, False,
     'Brass fountain pen with a smooth fine nib, converter and two ink cartridges in a gift box.'),
    ('Books & Stationery', 'Illustrated World Atlas', 'Atlas',
     '49.99', 15, 4.9, False,
     'A beautifully illustrated 320-page atlas with up-to-date maps, infographics and country profiles.'),
]

DEMO_ADMIN = {'email': 'admin@novamart.dev', 'password': 'Admin@1234', 'name': 'Store Admin'}
DEMO_CUSTOMER = {
    'email': 'jane@example.com', 'password': 'User@1234', 'name': 'Jane Cooper',
    'phone': '+1 555 010 2030', 'address': '742 Evergreen Terrace, Springfield, IL 62704',
}


def write_placeholder_image(label, initials, colors):
    """Generate a clean gradient SVG so the demo store looks designed offline."""
    c1, c2 = colors
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="{c1}"/>
      <stop offset="1" stop-color="{c2}"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#g)"/>
  <circle cx="660" cy="130" r="170" fill="#ffffff" opacity="0.10"/>
  <circle cx="120" cy="690" r="200" fill="#ffffff" opacity="0.08"/>
  <circle cx="400" cy="330" r="128" fill="#ffffff" opacity="0.14"/>
  <text x="400" y="378" font-family="Arial, Helvetica, sans-serif" font-size="112"
        font-weight="700" fill="#ffffff" opacity="0.95" text-anchor="middle">{initials}</text>
  <text x="400" y="498" font-family="Arial, Helvetica, sans-serif" font-size="32"
        font-weight="600" fill="#ffffff" opacity="0.92" text-anchor="middle">{label}</text>
</svg>"""
    folder = settings.MEDIA_ROOT / 'products'
    folder.mkdir(parents=True, exist_ok=True)
    file_path = folder / f'{label.lower().replace(" ", "-")}.svg'
    file_path.write_text(svg, encoding='utf-8')
    return f'products/{file_path.name}'


def slugify(name):
    return ''.join(c if c.isalnum() else '-' for c in name.lower()).strip('-').replace('--', '-')


class Command(BaseCommand):
    help = 'Seed the store with categories, products, demo users and sample orders.'

    def add_arguments(self, parser):
        parser.add_argument('--reset', action='store_true',
                            help='Delete existing catalog/orders/demo users first.')

    @transaction.atomic
    def handle(self, *args, **options):
        reset = options['reset']

        if reset:
            OrderItem.objects.all().delete()
            Order.objects.all().delete()
            Product.objects.all().delete()
            Category.objects.all().delete()
            User.objects.filter(email__in=(DEMO_ADMIN['email'], DEMO_CUSTOMER['email'])).delete()
            self.stdout.write(self.style.WARNING('Existing demo data removed.'))

        if Category.objects.exists():
            self.stdout.write(self.style.NOTICE(
                'Catalog already seeded — nothing to do. Use --reset to reseed.'))
            return

        # ------------------------------------------------ categories
        categories = {}
        for name, description, colors in CATEGORIES:
            categories[name] = Category.objects.create(name=name, description=description)
        self.stdout.write(self.style.SUCCESS(f'Created {len(categories)} categories.'))

        # -------------------------------------------------- products
        now = timezone.now()
        created = 0
        for index, (cat_name, name, label, price, stock, rating,
                    featured, description) in enumerate(PRODUCTS):
            initials = ''.join(w[0] for w in label.split()[:2]).upper()
            image_path = write_placeholder_image(label, initials, CATEGORIES[
                [c[0] for c in CATEGORIES].index(cat_name)][2])
            product = Product.objects.create(
                category=categories[cat_name],
                name=name,
                description=description,
                price=Decimal(price),
                stock=stock,
                rating=rating,
                is_featured=featured,
                image=image_path,
            )
            # Spread creation dates over the past month so "newest first"
            # ordering and the New Arrivals section look natural.
            Product.objects.filter(pk=product.pk).update(
                created_at=now - timedelta(hours=9 * index))
            created += 1
        self.stdout.write(self.style.SUCCESS(f'Created {created} products with placeholder images.'))

        # ----------------------------------------------------- users
        admin = User.objects.create_superuser(
            email=DEMO_ADMIN['email'], name=DEMO_ADMIN['name'],
            password=DEMO_ADMIN['password'])
        admin.role = 'admin'
        admin.save(update_fields=['role'])

        customer = User.objects.create_user(
            email=DEMO_CUSTOMER['email'], name=DEMO_CUSTOMER['name'],
            password=DEMO_CUSTOMER['password'],
            phone=DEMO_CUSTOMER['phone'], address=DEMO_CUSTOMER['address'])
        self.stdout.write(self.style.SUCCESS('Created demo admin + customer accounts.'))

        # --------------------------------------------- sample orders
        by_id = {p.name: p for p in Product.objects.all()}
        sample_orders = [
            {'status': 'Confirmed', 'payment': 'Pending', 'days_ago': 3,
             'items': [('Wireless Noise-Canceling Headphones', 1),
                       ('Stainless Steel Bottle 1L', 2)]},
            {'status': 'Delivered', 'payment': 'Paid', 'days_ago': 12,
             'items': [('Leather-Bound Journal', 3), ('Desk Organizer Set', 1)]},
        ]
        for spec in sample_orders:
            order = Order.objects.create(
                user=customer,
                unique_order_id=f"ORD-{(now - timedelta(days=spec['days_ago'])).strftime('%Y%m%d')}-{random.randint(1000, 9999)}",
                shipping_name=customer.name,
                shipping_email=customer.email,
                shipping_address=customer.address,
                phone=customer.phone,
                total_amount=Decimal('0.00'),
                payment_method='COD',
                payment_status=spec['payment'],
                order_status=spec['status'],
                created_at=now - timedelta(days=spec['days_ago']),
            )
            total = Decimal('0.00')
            for product_name, quantity in spec['items']:
                product = by_id[product_name]
                OrderItem.objects.create(
                    order=order, product=product,
                    quantity=quantity, price=product.price,
                    product_name=product.name,
                )
                total += product.price * quantity
                product.stock -= quantity
                product.save(update_fields=['stock'])
            order.total_amount = total
            order.save(update_fields=['total_amount'])
        self.stdout.write(self.style.SUCCESS(f'Created {len(sample_orders)} sample orders.'))

        self.stdout.write('')
        self.stdout.write(self.style.SUCCESS('Seed data ready. Demo accounts:'))
        self.stdout.write(f"  Admin    : {DEMO_ADMIN['email']} / {DEMO_ADMIN['password']}")
        self.stdout.write(f"  Customer : {DEMO_CUSTOMER['email']} / {DEMO_CUSTOMER['password']}")
        self.stdout.write('  (Django admin at /admin/ uses the admin account above)')
