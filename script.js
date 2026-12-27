/**
 * Josué Cardoso Reis — Psicólogo Clínico (CRP 05/28223)
 * Interações editoriais, scroll reveal escalonado, acessibilidade por teclado
 * e recolhimento coordenado dos elementos flutuantes no rodapé ético.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.add('js-ready');

  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var prefersReducedMotion = motionQuery.matches;

  function onMotionChange(e) {
    prefersReducedMotion = e.matches;
    if (prefersReducedMotion) {
      document.querySelectorAll('.reveal-item, .reveal-stagger').forEach(function (el) {
        el.classList.add('is-visible');
      });
    }
  }

  if (motionQuery.addEventListener) {
    motionQuery.addEventListener('change', onMotionChange);
  } else if (motionQuery.addListener) {
    motionQuery.addListener(onMotionChange);
  }

  /* --------------------------------------------------------------------------
     1. Fallback Elegante de Retrato (mostra monograma editorial se a imagem
        local assets/josue-perfil.png não estiver presente no diretório)
     -------------------------------------------------------------------------- */
  document.querySelectorAll('.js-portrait-img').forEach(function (img) {
    var frame = img.closest('.avatar-frame');
    if (!frame) return;

    function markFallback() {
      frame.classList.add('is-fallback');
    }
    function markLoaded() {
      if (img.naturalWidth > 0) {
        frame.classList.remove('is-fallback');
      } else {
        markFallback();
      }
    }

    img.addEventListener('error', markFallback);
    img.addEventListener('load', markLoaded);

    if (img.complete) {
      markLoaded();
    }
  });

  /* --------------------------------------------------------------------------
     2. Barra de Progresso, Header Fixo e Recolhimento Coordenado no Rodapé
     -------------------------------------------------------------------------- */
  var progressBar = document.getElementById('readingProgressBar');
  var siteHeader = document.getElementById('siteHeader');
  var floatingCta = document.getElementById('floatingCta');
  var treeStage = document.getElementById('treeStage');
  var siteFooter = document.getElementById('siteFooter');
  var footerVisible = false;
  var ticking = false;

  function setFloatingDocked(isDocked) {
    if (floatingCta) floatingCta.classList.toggle('is-docked', isDocked);
    if (treeStage) treeStage.classList.toggle('is-docked', isDocked);
  }

  if ('IntersectionObserver' in window && siteFooter) {
    var footerObserver = new IntersectionObserver(
      function (entries) {
        footerVisible = entries.some(function (entry) {
          return entry.isIntersecting;
        });
        updateOnScroll();
      },
      { threshold: 0.05 }
    );
    footerObserver.observe(siteFooter);
  }

  function updateOnScroll() {
    var scrollTop = window.scrollY || root.scrollTop;
    var docHeight = root.scrollHeight - root.clientHeight;

    if (progressBar && docHeight > 0) {
      var pct = Math.min(100, Math.max(0, (scrollTop / docHeight) * 100));
      progressBar.style.width = pct.toFixed(2) + '%';
    }

    if (siteHeader) {
      siteHeader.classList.toggle('is-scrolled', scrollTop > 16);
    }

    var nearBottom = docHeight > 0 && docHeight - scrollTop < 140;
    setFloatingDocked(footerVisible || nearBottom);

    ticking = false;
  }

  window.addEventListener(
    'scroll',
    function () {
      if (!ticking) {
        window.requestAnimationFrame(updateOnScroll);
        ticking = true;
      }
    },
    { passive: true }
  );
  window.addEventListener('resize', updateOnScroll, { passive: true });
  updateOnScroll();

  /* --------------------------------------------------------------------------
     3. Scroll Reveal & Stagger Discreto (IntersectionObserver)
     -------------------------------------------------------------------------- */
  var revealItems = document.querySelectorAll('.reveal-item');
  var staggerGroups = document.querySelectorAll('[data-stagger-group]');

  if (prefersReducedMotion || !('IntersectionObserver' in window)) {
    document.querySelectorAll('.reveal-item, .reveal-stagger').forEach(function (el) {
      el.classList.add('is-visible');
    });
  } else {
    var itemObserver = new IntersectionObserver(
      function (entries, obs) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var el = entry.target;
          var delay = parseInt(el.getAttribute('data-delay') || '0', 10);
          if (delay > 0) {
            setTimeout(function () {
              el.classList.add('is-visible');
            }, delay);
          } else {
            el.classList.add('is-visible');
          }
          obs.unobserve(el);
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -18px 0px' }
    );

    revealItems.forEach(function (el) {
      itemObserver.observe(el);
    });

    var groupObserver = new IntersectionObserver(
      function (entries, obs) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var children = entry.target.querySelectorAll('.reveal-stagger');
          children.forEach(function (child, index) {
            setTimeout(function () {
              child.classList.add('is-visible');
            }, index * 65);
          });
          obs.unobserve(entry.target);
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -18px 0px' }
    );

    staggerGroups.forEach(function (group) {
      groupObserver.observe(group);
    });
  }

  /* --------------------------------------------------------------------------
     4. Destaque de Seção Ativa na Navegação
     -------------------------------------------------------------------------- */
  var navLinks = document.querySelectorAll('.site-nav__link');
  var sections = document.querySelectorAll('main section[id]');

  if ('IntersectionObserver' in window && navLinks.length && sections.length) {
    var navObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var activeId = '#' + entry.target.id;
          navLinks.forEach(function (link) {
            link.classList.toggle('is-current', link.getAttribute('href') === activeId);
          });
        });
      },
      { rootMargin: '-32% 0px -56% 0px', threshold: 0 }
    );

    sections.forEach(function (sec) {
      navObserver.observe(sec);
    });
  }

  /* --------------------------------------------------------------------------
     5. Abas Interativas da Abordagem TCC (WAI-ARIA Tablist Completo)
     -------------------------------------------------------------------------- */
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.perspective-tab'));

  function activateTab(selectedTab) {
    tabs.forEach(function (tab) {
      var isSelected = tab === selectedTab;
      tab.classList.toggle('is-active', isSelected);
      tab.setAttribute('aria-selected', String(isSelected));
      tab.setAttribute('tabindex', isSelected ? '0' : '-1');
      var panelId = tab.getAttribute('aria-controls');
      var panel = panelId ? document.getElementById(panelId) : null;
      if (panel) {
        panel.hidden = !isSelected;
      }
    });
  }

  tabs.forEach(function (tab, idx) {
    tab.addEventListener('click', function () {
      activateTab(tab);
    });
    tab.addEventListener('keydown', function (e) {
      var nextIdx = null;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = tabs.length - 1;

      if (nextIdx !== null) {
        e.preventDefault();
        tabs[nextIdx].focus();
        activateTab(tabs[nextIdx]);
      }
    });
  });

  /* --------------------------------------------------------------------------
     6. Acordeão de Perguntas Frequentes (FAQ)
     -------------------------------------------------------------------------- */
  var faqList = document.getElementById('faqList');
  if (faqList) {
    var faqButtons = faqList.querySelectorAll('.faq-question');

    faqButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var isExpanded = btn.getAttribute('aria-expanded') === 'true';
        var currentAnswer = btn.nextElementSibling;

        faqButtons.forEach(function (otherBtn) {
          if (otherBtn !== btn) {
            otherBtn.setAttribute('aria-expanded', 'false');
            if (otherBtn.nextElementSibling) {
              otherBtn.nextElementSibling.classList.remove('is-open');
            }
          }
        });

        btn.setAttribute('aria-expanded', String(!isExpanded));
        if (currentAnswer) {
          currentAnswer.classList.toggle('is-open', !isExpanded);
        }
      });
    });
  }

  /* --------------------------------------------------------------------------
     7. Menu Mobile com Suporte a Teclado (Escape, clique fora e retorno de foco)
     -------------------------------------------------------------------------- */
  var menuToggle = document.getElementById('menuToggle');
  var mobileNav = document.getElementById('mobileNav');

  function closeMobileMenu(restoreFocus) {
    if (!menuToggle || !mobileNav) return;
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', 'Abrir menu de navegação');
    mobileNav.hidden = true;
    document.body.classList.remove('menu-open');
    if (restoreFocus) menuToggle.focus();
  }

  if (menuToggle && mobileNav) {
    menuToggle.addEventListener('click', function () {
      var expanded = menuToggle.getAttribute('aria-expanded') === 'true';
      if (expanded) {
        closeMobileMenu(false);
      } else {
        menuToggle.setAttribute('aria-expanded', 'true');
        menuToggle.setAttribute('aria-label', 'Fechar menu de navegação');
        mobileNav.hidden = false;
        document.body.classList.add('menu-open');
      }
    });

    mobileNav.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', function () {
        closeMobileMenu(false);
      });
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !mobileNav.hidden) {
        closeMobileMenu(true);
      }
    });

    document.addEventListener('click', function (e) {
      if (
        !mobileNav.hidden &&
        !mobileNav.contains(e.target) &&
        !menuToggle.contains(e.target)
      ) {
        closeMobileMenu(false);
      }
    });

    window.addEventListener(
      'resize',
      function () {
        if (window.innerWidth > 960 && !mobileNav.hidden) {
          closeMobileMenu(false);
        }
      },
      { passive: true }
    );
  }
})();
