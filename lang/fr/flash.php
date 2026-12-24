<?php

/**
 * Confirmation messages shown after an action.
 */
return [
    'not_allowed' => 'Vous n’avez pas l’autorisation de faire cela.',

    /** Accounts */
    'verification_sent'       => 'Nous vous avons envoyé un nouveau lien de confirmation.',
    'email_verified'          => 'Votre adresse e-mail est confirmée. Bienvenue.',
    'email_verification_sent' => 'Nous avons envoyé un lien de confirmation à :email. Votre adresse change dès que vous la confirmez.',
    'email_changed'           => 'Votre adresse e-mail a été changée.',
    'signed_up'               => 'Nous avons envoyé un e-mail à :email. Ouvrez le lien qu’il contient pour continuer.',
    'profile_updated'         => 'Votre profil a été enregistré.',
    'password_updated'        => 'Votre mot de passe a été changé.',
    'password_confirmed'      => 'C’est confirmé. Vous pouvez reprendre ce que vous faisiez.',
    'avatar_updated'          => 'Votre photo a été changée.',

    /** Projects */
    'project_created'    => 'Votre projet est prêt. Commencez par ajouter ses types de logement.',
    'project_updated'    => 'Le projet a été enregistré.',
    'project_deleted'    => 'Le projet a été supprimé.',
    'project_left'       => 'Vous avez quitté :project.',
    'role_renounced'     => 'Vous n’administrez plus ce projet.',
    'approval_requested' => 'Nous avons demandé à l’équipe :app de rendre votre projet illimité. Vous aurez bientôt de nos nouvelles.',
    'project_approved'   => ':project est approuvé : ses limites sont levées.',
    'project_restored'   => ':project est de retour, tel qu’il était.',
    'project_purged'     => ':project a été supprimé définitivement.',

    /** People */
    'invitation_sent'     => 'Invitation envoyée à :email.',
    'invitation_revoked'  => 'L’invitation a été retirée.',
    'invitation_accepted' => 'Bienvenue dans :project.',
    'invitation_declined' => 'Vous avez refusé l’invitation.',
    'invitation_sign_in'  => 'Cette invitation est pour :email. Connectez-vous avec ce compte pour l’accepter.',
    'restored'            => 'C’est de retour.',
    'account_blocked'     => 'Compte de :name bloqué : hors de tous les projets, sans connexion possible.',
    'account_unblocked'   => ':name peut de nouveau se connecter.',
    'account_deleted'     => 'Le compte de :name a été supprimé.',

    'added_to_family'    => ':name fait maintenant partie de la famille :family.',
    'join_requested'     => 'Votre demande est arrivée aux administrateurs de :project.',
    'join_withdrawn'     => 'Vous avez retiré votre demande.',
    'join_accepted'      => ':name fait maintenant partie du projet.',
    'join_declined'      => 'Vous avez refusé la demande de :name.',
    'member_updated'     => 'Enregistré.',
    'member_removed'     => 'La personne a été retirée du projet.',
    'superadmin_revoked' => ':name n’est plus superadministrateur.',

    /** Structure */
    'family_created'          => 'La famille a été ajoutée.',
    'family_updated'          => 'La famille a été enregistrée.',
    'family_deleted'          => 'La famille a été retirée.',
    'family_deleted_for_good' => 'La famille a été supprimée définitivement.',
    'unit_type_created'       => 'Le type de logement a été ajouté.',
    'unit_type_updated'       => 'Le type de logement a été enregistré.',
    'unit_type_deleted'       => 'Le type de logement a été retiré.',
    'unit_created'            => 'Le logement a été ajouté.',
    'unit_updated'            => 'Le logement a été enregistré.',
    'unit_deleted'            => 'Le logement a été retiré.',
    'plan_updated'            => 'Le plan a été enregistré.',

    /** Community */
    'event_created'      => 'L’événement a été créé.',
    'event_updated'      => 'L’événement a été enregistré.',
    'event_deleted'      => 'L’événement a été annulé.',
    'rsvp_attending'     => 'Parfait, à bientôt.',
    'rsvp_not_attending' => 'Merci de nous avoir prévenus.',
    'media_uploaded'     => 'Votre fichier est partagé.|Vos :count fichiers sont partagés.',
    'media_updated'      => 'La description a été enregistrée.',
    'media_deleted'      => 'Le fichier a été retiré.',

    /** Lottery */
    'lottery_scheduled'   => 'La date du tirage a été fixée.',
    'lottery_started'     => 'Le tirage est en cours. Les résultats apparaissent ici dans un instant.',
    'lottery_invalidated' => 'Le tirage a été invalidé. Tout le monde dans le projet peut lire pourquoi.',

    'notifications_read' => 'Toutes les notifications sont marquées comme lues.',

    'deploy_dev'              => 'Dev est en cours de déploiement depuis :branch. Suivez-le ci-dessous.',
    'deploy_production'       => ':environment est en cours de déploiement : il attend l’approbation sur GitHub.',
    'deploy_rollback'         => ':environment revient à la version précédente.',
    'deploy_fresh'            => ':environment repart de zéro, avec les données de démo. Suivez-le ci-dessous.',
    'deploy_refused'          => 'GitHub ne l’a pas lancé (:status). Vérifiez le jeton de déploiement.',
    'deploy_unreachable'      => 'GitHub n’a pas répondu : rien n’a été lancé. Réessayez dans un instant.',
    'upload_too_large'        => 'C’était trop à envoyer d’un coup. Partagez moins de fichiers, ou des fichiers plus légers.',
    'platform_settings_saved' => 'Les paramètres de la plateforme ont été enregistrés.',
    'page_expired'            => 'La page est restée ouverte longtemps. Réessayez.',
    'too_many_attempts'       => 'Trop de tentatives d’affilée. Patientez un instant, puis réessayez.',
    'changed_meanwhile'       => 'Cela a changé entre-temps. Vérifiez, puis réessayez.',
    'own_account_deleted'     => 'Votre compte a été supprimé.',
    'topic_opened'            => 'Votre sujet est ouvert.',
    'topic_removed'           => 'Le sujet a été retiré.',
    'error_solved'            => 'Marquée comme résolue.',
    'conversation_left'       => 'Vous avez quitté la conversation.',
    'family_asked'            => 'Vous avez demandé à rejoindre la famille :family.',
    'family_ask_cancelled'    => 'Votre demande a été annulée.',
    'family_ask_accepted'     => ':name est maintenant dans votre famille.',
    'family_ask_declined'     => 'Vous avez refusé :name.',
    'family_ask_undeclined'   => ':name peut demander à nouveau.',
    'family_left'             => 'Vous avez quitté votre famille.',
    'support_account_ready'   => 'Votre compte de support est prêt.',
];
